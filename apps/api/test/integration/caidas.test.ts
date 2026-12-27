import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { startApp, type Harness } from './harness.js';
import { wire } from './wire.js';

/** Postgres y Redis de verdad, a través de un cable que se corta o se queda mudo en plena faena. */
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

describe.each([['cortada', 'cut'], ['muda', 'mute']] as const)('base %s', (_, failure) => {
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
