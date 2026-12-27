import { randomUUID } from 'node:crypto';
import { getQueueToken } from '@nestjs/bullmq';
import { NestFactory } from '@nestjs/core';
import { readSheet } from 'read-excel-file/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkerModule } from '../../src/app.module.js';
import { ImportsService } from '../../src/modules/imports/index.js';
import { PASSWORD, startApp, type Harness, type Method } from './harness.js';

let h: Harness;
beforeAll(async () => { h = await startApp(); });
afterAll(async () => { await h.app.close(); });
beforeEach(() => h.reset());

const register = { name: 'Ana', email: 'Ana@Test.co', phone: '300 123 4567', password: PASSWORD, acceptTerms: true };
const catalog = async () => {
  const category = await h.db.category.create({ data: { slug: 'streaming', name: 'STREAMING' } });
  const admin = await h.user('ADMIN');
  const create = (over: object = {}) => h.call('POST', '/admin/catalog/products', {
    cookie: admin.cookie, body: { name: 'NETFLIX PANTALLA', categoryId: category.id, variants: [{ label: '30 DIAS', price: 8000 }, { label: '60 DIAS', price: 15000 }], ...over },
  });
  return { category, admin, create, product: (await create()).body };
};

describe('permisos', () => {
  it('todas las rutas de administración rechazan a visitantes y distribuidores', async () => {
    const { cookie } = await h.user('DISTRIBUTOR');
    const routes: { method: Method; url: string }[] = [];
    // Recorre las rutas reales registradas: una ruta nueva sin proteger rompe esta prueba
    const tree = h.app.getHttpAdapter().getInstance().printRoutes({ commonPrefix: false });
    const stack: string[] = [];
    for (const line of tree.split('\n')) {
      const m = /^([│\s]*)[├└]── (\S*)(?: \(([A-Z, ]+)\))?/.exec(line);
      if (!m) continue;
      const depth = m[1]!.length / 4;
      stack.length = depth;
      stack[depth] = m[2]!;
      const url = stack.join('').replace(/:\w+/g, randomUUID());
      if (m[3] && url.startsWith('/admin')) for (const method of m[3].split(', ')) if (method !== 'HEAD' && method !== 'OPTIONS') routes.push({ method: method as Method, url });
    }
    expect(routes.length).toBeGreaterThan(30);
    for (const { method, url } of routes) {
      expect((await h.call(method, url)).status, `${method} ${url} visitante`).toBe(401);
      expect((await h.call(method, url, { cookie })).status, `${method} ${url} distribuidor`).toBe(403);
    }
  });
  it('rechaza escrituras desde otra web aunque lleven la cookie', async () => {
    const { cookie } = await h.user('ADMIN');
    const send = (origin: string) => h.call('PUT', '/admin/site/catalogAccess', { cookie, headers: { origin }, body: { mode: 'public' } });
    expect([(await send('https://malo.test')).status, (await send('https://web.test')).status]).toEqual([403, 200]);
  });
});

describe('cuentas', () => {
  it('registro, sesión y cierre; guarda la autorización de datos', async () => {
    const res = await h.call('POST', '/auth/register', { body: register });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: expect.any(String), name: 'Ana', email: 'ana@test.co', role: 'DISTRIBUTOR' });
    expect(res.headers['set-cookie']).toMatch(/HttpOnly.*SameSite=Lax/);
    const cookie = h.cookieOf(res.headers);
    expect((await h.call('GET', '/auth/me', { cookie })).body.email).toBe('ana@test.co');
    expect(await h.db.user.findFirst()).toMatchObject({ phone: '573001234567', consentVersion: 'sin-publicar', consentAt: expect.any(Date) });
    await h.call('POST', '/auth/logout', { cookie });
    expect((await h.call('GET', '/auth/me', { cookie })).status).toBe(401);
  });
  it('nadie se registra como administrador', async () => {
    expect((await h.call('POST', '/auth/register', { body: { ...register, role: 'ADMIN' } })).body.role).toBe('DISTRIBUTOR');
  });
  it('20 registros simultáneos con el mismo correo crean una cuenta', async () => {
    const all = await Promise.all(Array.from({ length: 20 }, () => h.call('POST', '/auth/register', { body: register })));
    expect(all.filter((r) => r.status === 201)).toHaveLength(1);
    expect(all.filter((r) => r.status === 409)).toHaveLength(19);
  });
  it('bloquea tras 10 fallos y responde igual si el correo no existe', async () => {
    await h.user('DISTRIBUTOR', 'a@test.co');
    const login = (email: string, password: string) => h.call('POST', '/auth/login', { body: { email, password } });
    expect((await login('a@test.co', 'mala')).body).toEqual((await login('nadie@test.co', 'mala')).body);
    for (let i = 0; i < 9; i++) await login('a@test.co', 'mala');
    expect((await login('a@test.co', PASSWORD)).status).toBe(429);
  });
  it('limita los intentos por IP', async () => {
    const all = await Promise.all(Array.from({ length: 35 }, (_, i) => h.call('POST', '/auth/login', { body: { email: `x${i}@test.co`, password: 'x' } })));
    expect(all.filter((r) => r.status === 429)).toHaveLength(5);
  });
  it('suspender expulsa de inmediato', async () => {
    const admin = await h.user('ADMIN');
    const user = await h.user('DISTRIBUTOR');
    await h.call('PATCH', `/admin/users/${user.id}`, { cookie: admin.cookie, body: { status: 'SUSPENDED' } });
    expect((await h.call('GET', '/auth/me', { cookie: user.cookie })).status).toBe(401);
    expect((await h.call('POST', '/auth/login', { body: { email: user.email, password: PASSWORD } })).status).toBe(403);
    expect((await h.call('PATCH', `/admin/users/${admin.id}`, { cookie: admin.cookie, body: { status: 'SUSPENDED' } })).status).toBe(403);
  });
  it('el enlace de recuperación sirve una vez y cierra las sesiones', async () => {
    const admin = await h.user('ADMIN');
    const user = await h.user('DISTRIBUTOR');
    const { token } = (await h.call('POST', `/admin/users/${user.id}/reset-link`, { cookie: admin.cookie })).body;
    const reset = () => h.call('POST', '/auth/reset-password', { body: { token, password: 'otra-clave-nueva' } });
    expect((await Promise.all([reset(), reset(), reset()])).map((r) => r.status).sort()).toEqual([204, 401, 401]);
    expect((await h.call('GET', '/auth/me', { cookie: user.cookie })).status).toBe(401);
    expect((await h.call('POST', '/auth/login', { body: { email: user.email, password: 'otra-clave-nueva' } })).status).toBe(200);
  });
  it('no guarda tokens de sesión en claro', async () => {
    const { cookie } = await h.user('DISTRIBUTOR');
    expect((await h.db.session.findFirstOrThrow()).tokenHash).not.toBe(cookie.split('=')[1]);
  });
});

describe('catálogo', () => {
  it('lo que edita el dueño se ve de inmediato, pese a la caché', async () => {
    const { product, category, admin } = await catalog();
    const list = () => h.call('GET', '/catalog/products');
    expect((await list()).body.items[0]).toMatchObject({ name: 'NETFLIX PANTALLA', minPrice: 8000, maxPrice: 15000, variantCount: 2 });
    const res = await h.call('PUT', `/admin/catalog/products/${product.id}`, { cookie: admin.cookie, body: { name: 'NETFLIX 4K', categoryId: category.id, variants: [{ label: '30 DIAS', price: 9000 }] } });
    expect(res.body.slug).toBe(product.slug);
    expect(res.body.variants[0].id).toBe(product.variants.find((v: { label: string }) => v.label === '30 DIAS').id);
    expect((await list()).body.items[0]).toMatchObject({ name: 'NETFLIX 4K', minPrice: 9000, maxPrice: 9000 });
  });
  it('los borradores y las categorías ocultas no se filtran por ninguna ruta', async () => {
    const { create, category, product, admin } = await catalog();
    const draft = (await create({ name: 'SECRETO', status: 'DRAFT' })).body;
    expect((await h.call('GET', `/catalog/products/${draft.slug}`)).status).toBe(404);
    expect((await h.call('GET', '/catalog/products?q=secreto')).body.total).toBe(0);
    await h.call('PUT', `/admin/catalog/categories/${category.id}`, { cookie: admin.cookie, body: { name: 'STREAMING', isActive: false } });
    expect((await h.call('GET', '/catalog/products')).body.total).toBe(0);
    expect((await h.call('GET', `/catalog/products/${product.slug}`)).status).toBe(404);
    expect((await h.call('GET', '/catalog/categories')).body).toEqual([]);
  });
  it('busca sin tildes, por palabras sueltas, y trata % como texto', async () => {
    const { create } = await catalog();
    await create({ name: 'MÚSICA YOUTUBE PREMIUM', sku: 'YT' });
    const total = async (q: string) => (await h.call('GET', `/catalog/products?q=${encodeURIComponent(q)}`)).body.total;
    expect([await total('premium musica'), await total('MÚSICA'), await total('inexistente'), await total("' OR 1=1 --")]).toEqual([1, 1, 0, 0]);
  });
  it('ordena por precio dejando "Consultar" al final', async () => {
    const { create } = await catalog();
    await create({ name: 'HOTEL', variants: [{ label: 'x', price: null }] });
    await create({ name: 'BARATO', variants: [{ label: 'x', price: 100 }] });
    const names = async (sort: string) => (await h.call('GET', `/catalog/products?sort=${sort}`)).body.items.map((p: { name: string }) => p.name);
    expect(await names('price_asc')).toEqual(['BARATO', 'NETFLIX PANTALLA', 'HOTEL']);
    expect(await names('price_desc')).toEqual(['NETFLIX PANTALLA', 'BARATO', 'HOTEL']);
  });
  it('modo solo distribuidores: cierra catálogo y pedidos, y nada queda en cachés compartidas', async () => {
    const { admin, product } = await catalog();
    const user = await h.user('DISTRIBUTOR');
    await h.call('PUT', '/admin/site/catalogAccess', { cookie: admin.cookie, body: { mode: 'distributors' } });
    for (const url of ['/catalog/products', '/catalog/categories', `/catalog/products/${product.slug}`]) {
      const res = await h.call('GET', url);
      expect([res.status, res.headers['cache-control']]).toEqual([401, 'private, no-store']);
      expect((await h.call('GET', url, { cookie: user.cookie })).status).toBe(200);
    }
    const order = { customerName: 'A', idempotencyKey: randomUUID(), items: [{ variantId: product.variants[0].id, quantity: 1 }] };
    expect((await h.call('POST', '/orders', { body: order })).status).toBe(401);
  });
  it('cambia precios en lote y redondea a $100', async () => {
    const { product, admin } = await catalog();
    await h.call('PATCH', '/admin/catalog/products', { cookie: admin.cookie, body: { ids: [product.id], priceChangePercent: 7.3 } });
    expect((await h.call('GET', `/catalog/products/${product.slug}`)).body).toMatchObject({ minPrice: 8600, maxPrice: 16100 });
  });
  it('protege las categorías en uso y evita ciclos', async () => {
    const { category, admin } = await catalog();
    const child = (await h.call('POST', '/admin/catalog/categories', { cookie: admin.cookie, body: { name: 'HIJA', parentId: category.id } })).body;
    expect((await h.call('DELETE', `/admin/catalog/categories/${category.id}`, { cookie: admin.cookie })).status).toBe(409);
    expect((await h.call('PUT', `/admin/catalog/categories/${category.id}`, { cookie: admin.cookie, body: { name: 'S', parentId: child.id } })).status).toBe(400);
  });
  it('sigue atendiendo si Redis se cae', async () => {
    await catalog();
    const spies = (['get', 'set', 'incr'] as const).map((m) => vi.spyOn(h.redis, m).mockRejectedValue(new Error('caído')));
    try { expect((await h.call('GET', '/catalog/products')).body.total).toBe(1); } finally { spies.forEach((s) => s.mockRestore()); }
  });
  it('los errores no exponen detalles internos', async () => {
    const spy = vi.spyOn(h.db.product, 'count').mockRejectedValue(new Error('password=secreto'));
    await catalog();
    try {
      const res = await h.call('GET', '/catalog/products');
      expect([res.status, res.body]).toEqual([500, { statusCode: 500, message: 'Error interno' }]);
    } finally { spy.mockRestore(); }
  });
});

describe('pedidos', () => {
  it('usa los precios de la base, no los del navegador', async () => {
    const { product } = await catalog();
    const res = await h.call('POST', '/orders', { body: { customerName: 'Ana', idempotencyKey: randomUUID(), total: 1, items: [{ variantId: product.variants[0].id, quantity: 3, unitPrice: 1 }] } });
    expect([res.status, res.body.total]).toEqual([201, 24000]);
    expect(new URL(res.body.whatsappUrl).searchParams.get('text')).toContain('Total: $ 24.000');
  });
  it('un doble clic (10 envíos a la vez) crea un solo pedido', async () => {
    const { product } = await catalog();
    const body = { customerName: 'Ana', idempotencyKey: randomUUID(), items: [{ variantId: product.variants[0].id, quantity: 1 }] };
    const all = await Promise.all(Array.from({ length: 10 }, () => h.call('POST', '/orders', { body })));
    expect(new Set(all.map((r) => r.status))).toEqual(new Set([201]));
    expect(new Set(all.map((r) => r.body.code)).size).toBe(1);
    expect(await h.db.order.count()).toBe(1);
  });
  it('rechaza agotados y conserva el histórico si el producto se borra', async () => {
    const { product, admin, category } = await catalog();
    const [a, b] = product.variants;
    const order = (variantId: string) => h.call('POST', '/orders', { body: { customerName: 'Ana', idempotencyKey: randomUUID(), items: [{ variantId, quantity: 1 }] } });
    await order(a.id);
    await h.call('PUT', `/admin/catalog/products/${product.id}`, { cookie: admin.cookie, body: { name: 'N', categoryId: category.id, variants: [{ ...a, id: undefined }, { label: b.label, price: b.price, available: false }] } });
    expect((await order(b.id)).body).toMatchObject({ statusCode: 409, unavailable: [b.id] });
    expect((await h.call('DELETE', `/admin/catalog/products/${product.id}`, { cookie: admin.cookie })).status).toBe(204);
    expect((await h.call('GET', '/admin/orders', { cookie: admin.cookie })).body.items[0].items[0]).toMatchObject({ productName: 'NETFLIX PANTALLA', unitPrice: 8000 });
  });
  it('cada distribuidor ve solo sus pedidos', async () => {
    const { product } = await catalog();
    const [one, two] = [await h.user('DISTRIBUTOR', 'uno@test.co'), await h.user('DISTRIBUTOR', 'dos@test.co')];
    await h.call('POST', '/orders', { cookie: one.cookie, body: { customerName: 'Uno', idempotencyKey: randomUUID(), items: [{ variantId: product.variants[0].id, quantity: 1 }] } });
    expect((await h.call('GET', '/orders/mine', { cookie: one.cookie })).body.total).toBe(1);
    expect((await h.call('GET', '/orders/mine', { cookie: two.cookie })).body.total).toBe(0);
  });
});

describe('carga masiva', () => {
  const HEAD = 'sku;nombre;categoria;variante;precio;descripcion\n';
  const upload = async (csv: string, cookie: string) => h.upload('/admin/imports', cookie, 'productos.csv', csv);
  const apply = (id: string) => h.app.get(ImportsService).apply(id);

  it('vista previa, confirmación y aplicación por el proceso de tareas real', async () => {
    const admin = await h.user('ADMIN');
    const { body: job } = await upload(`${HEAD}N1;NETFLIX;DIGITAL > STREAMING;30 DIAS;$ 8.000;Pantalla\nN1;NETFLIX;DIGITAL > STREAMING;60 DIAS;15000;Pantalla\nH1;HOTEL;VIAJES;;;`, admin.cookie);
    expect(job).toMatchObject({ status: 'READY', summary: { rows: 3, products: 2, created: 2, updated: 0, newCategories: ['DIGITAL > STREAMING', 'VIAJES'] } });
    expect(await h.db.product.count()).toBe(0);
    const worker = await NestFactory.createApplicationContext(WorkerModule, { logger: false });
    try {
      const both = await Promise.all([1, 2].map(() => h.call('POST', `/admin/imports/${job.id}/confirm`, { cookie: admin.cookie })));
      expect(both.map((r) => r.status).sort()).toEqual([202, 409]);
      await vi.waitFor(async () => expect((await h.call('GET', `/admin/imports/${job.id}`, { cookie: admin.cookie })).body.status).toBe('DONE'), { timeout: 10_000, interval: 50 });
    } finally { await worker.close(); }
    const { items } = (await h.call('GET', '/catalog/products?sort=name')).body;
    expect(items).toMatchObject([{ name: 'HOTEL', minPrice: null }, { name: 'NETFLIX', minPrice: 8000, maxPrice: 15000, category: { slug: 'streaming' } }]);
  });
  it('con un solo error no se puede confirmar', async () => {
    const admin = await h.user('ADMIN');
    const { body } = await upload(`${HEAD}N1;NETFLIX;A;;8000;\nN2;OTRO;A;;caro;`, admin.cookie);
    expect(body).toMatchObject({ status: 'INVALID', errors: [{ row: 3, column: 'precio' }] });
    expect((await h.call('POST', `/admin/imports/${body.id}/confirm`, { cookie: admin.cookie })).status).toBe(409);
  });
  it('actualiza por SKU: conserva enlace, agotados y columnas ausentes', async () => {
    const { admin, product, category } = await catalog();
    await h.call('PUT', `/admin/catalog/products/${product.id}`, { cookie: admin.cookie, body: { name: 'NETFLIX', description: 'Texto', categoryId: category.id, variants: [{ label: '30 DIAS', price: 1, available: false }, { label: 'VIEJA', price: 2 }] } });
    const { body } = await upload(`sku;nombre;categoria;variante;precio\n${product.sku};NETFLIX NUEVO;streaming;30 DIAS;9000\n${product.sku};NETFLIX NUEVO;streaming;90 DIAS;20000`, admin.cookie);
    expect(body.summary).toMatchObject({ created: 0, updated: 1, newCategories: [] });
    await h.db.importJob.update({ where: { id: body.id }, data: { status: 'QUEUED' } });
    await apply(body.id);
    const saved = (await h.call('GET', `/catalog/products/${product.slug}`)).body;
    expect(saved).toMatchObject({ name: 'NETFLIX NUEVO', description: 'Texto', minPrice: 20000, variants: [{ label: '30 DIAS', price: 9000, available: false }, { label: '90 DIAS', price: 20000, available: true }] });
  });
  it('si falla a mitad no cambia nada, y aplicar dos veces no duplica', async () => {
    const admin = await h.user('ADMIN');
    const { body } = await upload(`${HEAD}N1;A;NUEVA;;1000;\nN2;B;NUEVA;;2000;`, admin.cookie);
    await h.db.importJob.update({ where: { id: body.id }, data: { status: 'QUEUED' } });
    await h.db.$executeRaw`ALTER TABLE variants ADD CONSTRAINT falla CHECK (price <> 2000)`;
    try { await expect(apply(body.id)).rejects.toThrow(); } finally { await h.db.$executeRaw`ALTER TABLE variants DROP CONSTRAINT falla`; }
    expect([await h.db.product.count(), await h.db.category.count()]).toEqual([0, 0]);
    expect((await Promise.all([apply(body.id), apply(body.id)])).sort()).toEqual([false, true]);
    expect(await h.db.product.count()).toBe(2);
  });
  it('exportar, y volver a subir ese Excel, deja todo igual', async () => {
    const { admin, create } = await catalog();
    await create({ name: '=FORMULA()', sku: 'F1', imageUrls: ['https://a.co/1.jpg', 'https://a.co/2.jpg'], description: 'Línea 1\nLínea 2', status: 'DRAFT' });
    const snapshot = () => h.db.product.findMany({ orderBy: { sku: 'asc' }, omit: { updatedAt: true, position: true }, include: { variants: { orderBy: { label: 'asc' } } } });
    const before = await snapshot();
    const file = await h.call('GET', '/admin/imports/export', { cookie: admin.cookie });
    expect(await readSheet(file.raw)).toHaveLength(5);
    const { body } = await h.upload('/admin/imports', admin.cookie, 'productos.xlsx', file.raw);
    expect(body).toMatchObject({ status: 'READY', errors: [], summary: { created: 0, updated: 2 } });
    await h.db.importJob.update({ where: { id: body.id }, data: { status: 'QUEUED' } });
    await apply(body.id);
    expect(await snapshot()).toEqual(before);
  });
  it('la plantilla que descarga el dueño es válida', async () => {
    const admin = await h.user('ADMIN');
    const file = await h.call('GET', '/admin/imports/template', { cookie: admin.cookie });
    expect((await h.upload('/admin/imports', admin.cookie, 'p.xlsx', file.raw)).body).toMatchObject({ status: 'READY', summary: { products: 2 } });
  });
  it('rechaza archivos dañados, ajenos o gigantes', async () => {
    const { cookie } = await h.user('ADMIN');
    expect((await h.upload('/admin/imports', cookie, 'a.exe', 'x')).status).toBe(400);
    expect((await h.upload('/admin/imports', cookie, 'a.xlsx', 'no soy excel')).status).toBe(400);
    expect((await h.upload('/admin/imports', cookie, 'a.csv', Buffer.alloc(11 * 1024 * 1024, 'a'))).status).toBe(413);
  });
  it('si la cola falla, la carga queda lista para reintentar', async () => {
    const admin = await h.user('ADMIN');
    const { body } = await upload(`${HEAD}N1;A;NUEVA;;1000;`, admin.cookie);
    const spy = vi.spyOn(h.app.get(getQueueToken('catalog-import'), { strict: false }), 'add').mockRejectedValue(new Error('caído'));
    try { expect((await h.call('POST', `/admin/imports/${body.id}/confirm`, { cookie: admin.cookie })).status).toBe(503); } finally { spy.mockRestore(); }
    expect((await h.db.importJob.findFirstOrThrow()).status).toBe('READY');
  });
  it('si la cola no responde, corta a los 3 s en vez de colgarse', async () => {
    const admin = await h.user('ADMIN');
    const { body } = await upload(`${HEAD}N1;A;NUEVA;;1000;`, admin.cookie);
    const spy = vi.spyOn(h.app.get(getQueueToken('catalog-import'), { strict: false }), 'add').mockReturnValue(new Promise(() => undefined));
    const start = Date.now();
    try { expect((await h.call('POST', `/admin/imports/${body.id}/confirm`, { cookie: admin.cookie })).status).toBe(503); } finally { spy.mockRestore(); }
    expect(Date.now() - start).toBeLessThan(5000);
    expect((await h.db.importJob.findFirstOrThrow()).status).toBe('READY');
  });
  it('el proceso de tareas retoma al arrancar lo que quedó a medias', async () => {
    const admin = await h.user('ADMIN');
    const { body } = await upload(`${HEAD}N1;A;NUEVA;;1000;`, admin.cookie);
    await h.db.importJob.update({ where: { id: body.id }, data: { status: 'QUEUED' } });
    const worker = await NestFactory.createApplicationContext(WorkerModule, { logger: false });
    try { await vi.waitFor(async () => expect(await h.db.product.count()).toBe(1), { timeout: 10_000, interval: 50 }); } finally { await worker.close(); }
  });
});

describe('capacitaciones', () => {
  it('temario público, contenido solo con cuenta, y progreso', async () => {
    const admin = await h.user('ADMIN');
    const user = await h.user('DISTRIBUTOR');
    const as = { cookie: admin.cookie };
    const course = (await h.call('POST', '/admin/training/courses', { ...as, body: { title: 'Cómo vender más', published: true } })).body;
    const add = async (title: string) => (await h.call('POST', `/admin/training/courses/${course.id}/lessons`, { ...as, body: { title, body: 'CONTENIDO', videoId: randomUUID(), durationSeconds: 60 } })).body;
    const [one, two] = [await add('Uno'), await add('Dos')];
    const outline = await h.call('GET', '/training/courses/como-vender-mas');
    expect(outline.body.lessons.map((l: { title: string }) => l.title)).toEqual(['Uno', 'Dos']);
    expect(JSON.stringify(outline.body)).not.toMatch(/CONTENIDO|video/i);
    expect((await h.call('GET', '/training/courses')).body[0]).toMatchObject({ lessonCount: 2, durationSeconds: 120 });

    expect((await h.call('GET', `/training/lessons/${one.id}`)).status).toBe(401);
    await Promise.all([1, 2, 3].map(() => h.call('PUT', `/training/lessons/${one.id}/completed`, user)));
    const lesson = (await h.call('GET', `/training/lessons/${one.id}`, user)).body;
    expect(lesson).toMatchObject({ body: 'CONTENIDO', completed: true, videoUrl: expect.stringContaining('token=') });
    expect((await h.call('GET', '/training/progress', user)).body).toEqual([{ courseId: course.id, lessonIds: [one.id] }]);

    await h.call('PUT', `/admin/training/courses/${course.id}/lessons/order`, { ...as, body: { ids: [two.id, one.id] } });
    expect((await h.call('GET', '/training/courses/como-vender-mas')).body.lessons[0].title).toBe('Dos');
    await h.call('PUT', `/admin/training/courses/${course.id}`, { ...as, body: { title: 'x', published: false } });
    expect((await h.call('GET', `/training/lessons/${one.id}`, user)).status).toBe(404);
  });
});

describe('panel', () => {
  it('edita el sitio, valida y deja rastro sin guardar valores', async () => {
    const { cookie } = await h.user('ADMIN');
    const put = (key: string, body: unknown) => h.call('PUT', `/admin/site/${key}`, { cookie, body });
    expect((await put('announcement', { enabled: true, text: 'Feliz 2027', background: '#000000', color: '#ffffff' })).status).toBe(200);
    expect((await h.call('GET', '/site')).body.announcement.text).toBe('Feliz 2027');
    expect((await put('announcement', { text: '' })).status).toBe(400);
    expect((await put('__proto__', {})).status).toBe(400);
    const { items } = (await h.call('GET', '/admin/audit', { cookie })).body;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ method: 'PUT', path: '/admin/site/announcement', fields: ['enabled', 'text', 'background', 'color'] });
    expect(JSON.stringify(items)).not.toContain('Feliz');
  });
  it('resume el negocio y firma subidas', async () => {
    const { admin } = await catalog();
    expect((await h.call('GET', '/admin/dashboard', admin)).body).toMatchObject({ products: { ACTIVE: 1 }, distributors: 0 });
    expect((await h.call('POST', '/admin/media/uploads', { ...admin, body: { contentType: 'image/png', size: 5 } })).body.publicUrl).toMatch(/^https:\/\/cdn\.test\/media\/.+\.png$/);
    expect((await h.call('POST', '/admin/media/uploads', { ...admin, body: { contentType: 'text/html', size: 5 } })).status).toBe(400);
  });
  it('salud', async () => expect((await h.call('GET', '/health/ready')).body).toEqual({ database: true, redis: true }));
});
