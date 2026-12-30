import { randomUUID } from 'node:crypto';
import { getQueueToken } from '@nestjs/bullmq';
import { Worker, type Job, type Queue } from 'bullmq';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { IMPORT_QUEUE } from '../../src/modules/imports/imports.service.js';
import { ImportsProcessor, ImportsService } from '../../src/modules/imports/index.js';
import { startApp, type Harness } from './harness.js';
import { wire } from './wire.js';

/** Postgres y Redis de verdad, a través de un cable que se corta o se queda mudo en plena faena. */
// Cada una espera cortes de varios segundos, uno tras otro. Lo que debe tardar la API se mira en cada prueba
vi.setConfig({ testTimeout: 60_000 });
let h: Harness, pg: Awaited<ReturnType<typeof wire>>, redis: typeof pg;
beforeAll(async () => {
  [pg, redis] = [await wire(process.env.DATABASE_URL!), await wire(process.env.REDIS_URL!)];
  Object.assign(process.env, { DATABASE_URL: pg.url, REDIS_URL: redis.url, DATABASE_TIMEOUT_MS: '1000' });
  h = await startApp();
});
afterAll(async () => { await h.app.close(); pg.close(); redis.close(); });
beforeEach(() => h.reset());

const FRIENDLY = 'Algo falló de nuestro lado. Intenta de nuevo en unos segundos.';
const back = () => vi.waitFor(async () => expect((await h.call('GET', '/health/ready')).body).toEqual({ database: true, redis: true }), { timeout: 8_000, interval: 100 });
const timed = async <T>(run: () => Promise<T>) => { const start = Date.now(); return { result: await run(), ms: Date.now() - start }; };
const buy = (variantId: string) => h.call('POST', '/orders', { body: { idempotencyKey: randomUUID(), items: [{ variantId, quantity: 1 }] } });

describe.each([['cortado', 'cut'], ['mudo', 'mute']] as const)('Redis %s', (_, failure) => {
  it('la página, los pedidos y el panel siguen, y lo que edita el dueño se ve', async () => {
    const { product, admin, category } = await h.catalog();
    await h.call('GET', '/catalog/products');
    redis[failure]();
    const { result, ms } = await timed(() => Promise.all([
      h.call('GET', '/catalog/products'), h.call('GET', '/site'), h.call('GET', '/training/courses'), h.call('GET', '/auth/me', admin), h.call('GET', '/admin/orders', admin), buy(product.variants[0].id),
    ]));
    expect(result.map((r) => r.status)).toEqual([200, 200, 200, 200, 200, 201]);
    expect(ms).toBeLessThan(3_000);
    expect((await h.call('PUT', `/admin/catalog/products/${product.id}`, { ...admin, body: { name: 'CAMBIADO', categoryId: category.id, variants: [{ label: 'x', price: 1 }] } })).status).toBe(200);
    expect((await h.call('GET', '/catalog/products')).body.items[0].name).toBe('CAMBIADO');
    // Se informa, pero no se saca de servicio: sin Redis sí se puede atender
    expect(await h.call('GET', '/health/ready')).toMatchObject({ status: 200, body: { database: true, redis: false } });
    redis.fix(); await back();
  });
  it('probar códigos sigue teniendo freno', async () => {
    redis[failure]();
    const tries: number[] = [];
    for (let i = 0; i < 12; i++) tries.push((await h.call('POST', '/auth/login', { ip: failure === 'cut' ? '203.0.113.1' : '203.0.113.2', body: { code: 'ZZZZ-ZZZZ-ZZZZ' } })).status);
    expect(tries).toEqual([...Array(10).fill(401), 429, 429]);
    redis.fix(); await back();
  });
  it('lo confirmado que no alcanza a entrar a la cola sigue confirmado, y entra solo cuando se pueda', async () => {
    const { id } = await h.db.importJob.create({ data: { fileName: 'a.csv', status: 'QUEUED', payload: {}, summary: {}, errors: [], createdBy: randomUUID() } });
    redis[failure]();
    await h.app.get(ImportsService).resumePending();
    expect((await h.db.importJob.findUniqueOrThrow({ where: { id } })).status).toBe('QUEUED');
    redis.fix(); await back();
    await h.app.get(ImportsService).resumePending();
    const waiting = await h.app.get<Queue>(getQueueToken(IMPORT_QUEUE)).getWaiting();
    expect(waiting.map((job) => job.data.id)).toContain(id);
  });
  it('una carga masiva no se queda colgada ni a medias: se avisa y queda lista para reintentar', async () => {
    const { cookie } = await h.admin();
    const job = (await h.upload('/admin/imports', cookie, 'a.csv', 'sku;nombre;categoria;precio\nN1;A;NUEVA;1000')).body;
    redis[failure]();
    const { result, ms } = await timed(() => h.call('POST', `/admin/imports/${job.id}/confirm`, { cookie }));
    expect([result.status, ms < 5_000]).toEqual([503, true]);
    expect((await h.db.importJob.findFirstOrThrow()).status).toBe('READY');
    redis.fix(); await back();
    expect((await h.call('POST', `/admin/imports/${job.id}/confirm`, { cookie })).status).toBe(202);
  });
});

it('cada cinco minutos se buscan las cargas confirmadas que nunca entraron a la cola', async () => {
  const queue = h.app.get<Queue>(getQueueToken(IMPORT_QUEUE)), waiting = async () => (await queue.getWaiting()).map((job) => job.data.id);
  // El proceso de tareas, con su reloj adelantado y sin tomar trabajo: así se ve lo que entra a la cola
  const worker = new Worker(IMPORT_QUEUE, null, { connection: queue.opts.connection, autorun: false }), tasks = Object.defineProperty(new ImportsProcessor(h.app.get(ImportsService)), 'worker', { value: worker });
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  try {
    await tasks.onApplicationBootstrap();
    const { id } = await h.db.importJob.create({ data: { fileName: 'a.csv', status: 'QUEUED', payload: {}, summary: {}, errors: [], createdBy: randomUUID() } });
    vi.advanceTimersByTime(5 * 60_000 - 1);
    await new Promise((done) => setTimeout(done, 300));
    expect(await waiting()).not.toContain(id);
    vi.advanceTimersByTime(1);
    for (let i = 0; i < 50 && !(await waiting()).includes(id); i++) await new Promise((done) => setTimeout(done, 100));
    expect(await waiting()).toContain(id);
  } finally { tasks.onModuleDestroy(); vi.useRealTimers(); await worker.close(); }
});

describe.each([['cortada', 'cut'], ['muda', 'mute']] as const)('base %s', (_, failure) => {
  it('una carga que no se pudo aplicar ni marcar como fallida se retoma sola', async () => {
    const { id } = await h.db.importJob.create({ data: { fileName: 'a.csv', status: 'QUEUED', payload: { products: [], columns: {} }, summary: {}, errors: [], createdBy: randomUUID() } });
    const imports = h.app.get(ImportsService), queue = h.app.get<Queue>(getQueueToken(IMPORT_QUEUE)), status = async () => (await h.db.importJob.findUniqueOrThrow({ where: { id } })).status;
    pg[failure]();
    await new ImportsProcessor(imports).failed({ data: { id }, attemptsMade: 3, opts: { attempts: 3 } } as Job<{ id: string }>, new Error('sin base'));
    // Buscar qué quedó pendiente con la base caída tampoco tumba nada
    await imports.resumePending();
    pg.fix(); await back();
    expect([await status(), await queue.getWaitingCount()]).toEqual(['QUEUED', 0]);
    await imports.resumePending();
    expect([await queue.getWaitingCount(), await imports.apply(id), await status()]).toEqual([1, true, 'DONE']);
  });
  it('lo ya visto se sigue entregando, lo demás falla pronto y sin contar por qué, y vuelve sola', async () => {
    const { product, admin } = await h.catalog();
    await h.call('GET', '/catalog/products'); await h.call('GET', '/site');
    const before = await h.db.order.count();
    pg[failure]();
    const { result, ms } = await timed(() => Promise.all([
      h.call('GET', '/catalog/products'), h.call('GET', '/site'), h.call('GET', '/health/live'), h.call('GET', '/health/ready'),
      h.call('GET', '/catalog/products?q=nunca+buscado'), h.call('GET', '/admin/dashboard', admin), buy(product.variants[0].id),
    ]));
    expect(result.map((r) => r.status)).toEqual([200, 200, 200, 503, 500, 500, 500]);
    for (const r of result.slice(4)) expect(r.body).toEqual({ statusCode: 500, message: FRIENDLY });
    expect(ms).toBeLessThan(3_500);
    pg.fix(); await back();
    expect((await buy(product.variants[0].id)).status).toBe(201);
    expect(await h.db.order.count()).toBe(before + 1);
  });
});

it('llena, responde 503 al instante en vez de encolar, y al vaciarse vuelve sola', async () => {
  await h.catalog();
  pg.mute();
  const waiting = Array.from({ length: 80 }, (_, i) => h.call('GET', `/catalog/products?q=lenta${i}`));
  await new Promise((r) => setTimeout(r, 100));
  const { result, ms } = await timed(() => h.call('GET', '/catalog/categories'));
  expect([result.status, result.headers['retry-after'], ms < 200]).toEqual([503, '2', true]);
  // La salud contesta siempre: si no, el servidor se reiniciaría justo cuando más se necesita
  expect((await h.call('GET', '/health/live')).status).toBe(200);
  await Promise.all(waiting);
  pg.fix(); await back();
  expect((await h.call('GET', '/catalog/categories')).status).toBe(200);
});
