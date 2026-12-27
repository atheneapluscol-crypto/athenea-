import { randomUUID } from 'node:crypto';
import { getQueueToken } from '@nestjs/bullmq';
import { NestFactory } from '@nestjs/core';
import { readSheet } from 'read-excel-file/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkerModule } from '../../src/app.module.js';
import { accessLink } from '../../src/modules/identity/index.js';
import { ImportsService } from '../../src/modules/imports/index.js';
import { PASSWORD, startApp, type Harness, type Method } from './harness.js';

let h: Harness;
beforeAll(async () => { h = await startApp(); });
afterAll(async () => { await h.app.close(); });
beforeEach(() => h.reset());

const catalog = async () => {
  const category = await h.db.category.create({ data: { slug: 'streaming', name: 'STREAMING' } });
  const admin = await h.admin();
  const create = (over: object = {}) => h.call('POST', '/admin/catalog/products', {
    cookie: admin.cookie, body: { name: 'NETFLIX PANTALLA', categoryId: category.id, variants: [{ label: '30 DIAS', price: 8000 }, { label: '60 DIAS', price: 15000 }], ...over },
  });
  return { category, admin, create, product: (await create()).body };
};

describe('permisos', () => {
  it('todas las rutas de administración rechazan a visitantes', async () => {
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
    }
  });
  it('rechaza escrituras desde otra web aunque lleven la cookie', async () => {
    const { cookie } = await h.admin();
    const send = (origin: string) => h.call('PUT', '/admin/site/faqs', { cookie, headers: { origin }, body: [] });
    expect([(await send('https://malo.test')).status, (await send('https://web.test')).status]).toEqual([403, 200]);
  });
});

describe('cuentas', () => {
  it('no existe registro público', async () => expect((await h.call('POST', '/auth/register', { body: {} })).status).toBe(404));
  it('sesión y cierre', async () => {
    const { cookie } = await h.admin();
    expect((await h.call('GET', '/auth/me', { cookie })).body).toEqual({ id: expect.any(String), name: 'Admin', email: 'admin@test.co', google: null });
    await h.call('POST', '/auth/logout', { cookie });
    expect((await h.call('GET', '/auth/me', { cookie })).status).toBe(401);
  });
  it('el panel es de una persona: el comando le da su enlace y no abre otra cuenta', async () => {
    const token = await accessLink(h.db, 'dueno@test.co');
    expect((await h.call('POST', '/auth/reset-password', { body: { token, password: 'mi-clave-propia' } })).status).toBe(204);
    expect((await h.call('POST', '/auth/login', { body: { email: 'Dueno@Test.co', password: 'mi-clave-propia' } })).status).toBe(200);
    await expect(accessLink(h.db, 'otro@test.co')).rejects.toThrow('dueno@test.co');
    expect(await h.db.user.count()).toBe(1);
  });
  it('cambia su contraseña con la actual, sale de los demás equipos y sigue adentro en este', async () => {
    const { cookie, email } = await h.admin(), other = h.cookieOf((await h.call('POST', '/auth/login', { body: { email, password: PASSWORD } })).headers);
    const change = (current: string) => h.call('POST', '/auth/password', { cookie, body: { current, password: 'otra-clave-nueva' } });
    expect((await change('no-es-esa')).body.message).toBe('La contraseña actual no coincide');
    const done = await change(PASSWORD);
    expect(done.status).toBe(204);
    const inside = async (c: string) => (await h.call('GET', '/auth/me', { cookie: c })).status;
    expect([await inside(h.cookieOf(done.headers)), await inside(cookie), await inside(other)]).toEqual([200, 401, 401]);
  });
  it('bloquea tras 10 fallos y responde igual si el correo no existe', async () => {
    await h.admin('a@test.co');
    const login = (email: string, password: string) => h.call('POST', '/auth/login', { body: { email, password } });
    expect((await login('a@test.co', 'mala')).body).toEqual((await login('nadie@test.co', 'mala')).body);
    for (let i = 0; i < 9; i++) await login('a@test.co', 'mala');
    expect((await login('a@test.co', PASSWORD)).status).toBe(429);
  });
  it('limita los intentos por IP', async () => {
    const all = await Promise.all(Array.from({ length: 35 }, (_, i) => h.call('POST', '/auth/login', { body: { email: `x${i}@test.co`, password: 'x' } })));
    expect(all.filter((r) => r.status === 429)).toHaveLength(5);
  });
  it('las lecturas del servidor web no gastan el límite por IP; todo lo demás sí', async () => {
    const limited = async (method: 'GET' | 'POST', url: string, key: string) => 'x-ratelimit-limit' in (await h.call(method, url, { headers: { 'x-web-key': key }, body: method === 'POST' ? {} : undefined })).headers;
    expect(await limited('GET', '/site', 'clave-del-servidor-web-123')).toBe(false);
    expect(await limited('GET', '/site', 'otra')).toBe(true);
    expect(await limited('POST', '/auth/login', 'clave-del-servidor-web-123')).toBe(true);
  });
  it('suspender expulsa de inmediato', async () => {
    const user = await h.admin();
    await h.db.user.update({ where: { id: user.id }, data: { status: 'SUSPENDED' } });
    expect((await h.call('GET', '/auth/me', { cookie: user.cookie })).status).toBe(401);
    expect((await h.call('POST', '/auth/login', { body: { email: user.email, password: PASSWORD } })).status).toBe(403);
  });
  it('el enlace de recuperación sirve una vez y cierra las sesiones', async () => {
    const user = await h.admin(), token = await accessLink(h.db, user.email);
    const reset = () => h.call('POST', '/auth/reset-password', { body: { token, password: 'otra-clave-nueva' } });
    expect((await Promise.all([reset(), reset(), reset()])).map((r) => r.status).sort()).toEqual([204, 401, 401]);
    expect((await h.call('GET', '/auth/me', { cookie: user.cookie })).status).toBe(401);
    expect((await h.call('POST', '/auth/login', { body: { email: user.email, password: 'otra-clave-nueva' } })).status).toBe(200);
  });
  it('no guarda tokens de sesión en claro', async () => {
    const { cookie } = await h.admin('otro@test.co');
    expect((await h.db.session.findFirstOrThrow()).tokenHash).not.toBe(cookie.split('=')[1]);
  });
});

describe('entrar con Google', () => {
  /** Google de mentira: responde al código con la cuenta que se le diga. */
  const google = (claims: object) => vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    expect(String(url)).toBe('https://oauth2.googleapis.com/token');
    const sent = new URLSearchParams(String(init?.body));
    expect([sent.get('redirect_uri'), sent.get('client_secret'), sent.get('code_verifier')?.length]).toEqual(['https://web.test/api/auth/google/callback', 'secreto-de-prueba', 43]);
    return Response.json({ id_token: `x.${Buffer.from(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'cliente-de-prueba', exp: Date.now() / 1000 + 60, sub: '1001', email_verified: true, ...claims })).toString('base64url')}.x` });
  });
  afterEach(() => { vi.restoreAllMocks(); });
  /** Sale hacia Google y vuelve, como lo haría el navegador. `session`: para conectarla estando adentro. */
  const travel = async (claims: object, { to = '', session = '', change = {} }: { to?: string; session?: string; change?: Record<string, string> } = {}) => {
    const out = session ? await h.call('POST', '/auth/google', { cookie: session }) : await h.call('GET', `/auth/google${to ? `?volver=${encodeURIComponent(to)}` : ''}`);
    const url = new URL(session ? out.body.url : String(out.headers.location)), trip = h.cookieOf(out.headers), nonce = url.searchParams.get('nonce')!;
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    google({ nonce, ...claims });
    const back = await h.call('GET', `/auth/google/callback?${new URLSearchParams({ code: 'c', state: url.searchParams.get('state')!, ...change })}`, { cookie: [trip, session].filter(Boolean).join('; ') });
    const cookie = [back.headers['set-cookie']].flat().map(String).find((c) => c.startsWith('athenea_session='))?.split(';')[0];
    return { to: String(back.headers.location), cookie };
  };
  const me = async (cookie?: string) => (await h.call('GET', '/auth/me', { cookie })).body;

  it('entra quien ya tiene la cuenta, vuelve a donde iba y no crea a nadie', async () => {
    await h.admin('dueno@gmail.com');
    const first = await travel({ email: 'Dueno@Gmail.com' }, { to: '/panel/productos?estado=x' });
    expect(first.to).toBe('/panel/productos?estado=x');
    expect(await me(first.cookie)).toMatchObject({ email: 'dueno@gmail.com', google: 'dueno@gmail.com' });
    // Ya se reconoce por su número, aunque cambie de correo; otra persona con ese correo, no
    expect((await travel({ email: 'nuevo@gmail.com' })).cookie).toBeTruthy();
    expect(await travel({ email: 'dueno@gmail.com', sub: '2002' })).toEqual({ to: '/panel/entrar?google=otra', cookie: undefined });
    expect(await h.db.user.count()).toBe(1);
  });
  it('un correo por el que Google no responde no abre la cuenta; conectada desde adentro, sí', async () => {
    const { cookie } = await h.admin('dueno@empresa.co');
    expect((await travel({ email: 'dueno@empresa.co' })).to).toBe('/panel/entrar?google=otra');
    expect((await travel({ email: 'personal@gmail.com' }, { session: cookie })).to).toBe('/panel?google=listo');
    expect(await me((await travel({ email: 'personal@gmail.com' })).cookie)).toMatchObject({ email: 'dueno@empresa.co', google: 'personal@gmail.com' });
    await h.call('DELETE', '/auth/google', { cookie });
    expect((await travel({ email: 'personal@gmail.com' })).to).toBe('/panel/entrar?google=otra');
  });
  it('conectar o desconectar pide haber entrado', async () => {
    for (const method of ['POST', 'DELETE'] as const) expect((await h.call(method, '/auth/google')).status).toBe(401);
    expect((await h.call('GET', '/auth/options')).body).toEqual({ google: true });
  });
  it('rechaza respuestas de otro intento, de otra página, vencidas o canceladas', async () => {
    await h.admin('dueno@gmail.com');
    const email = 'dueno@gmail.com', bad = '/panel/entrar?google=fallo';
    for (const claims of [{ nonce: 'otro' }, { aud: 'otra-pagina' }, { exp: 1 }, { iss: 'https://malo.test' }, { email_verified: false }]) expect(await travel({ email, ...claims })).toEqual({ to: bad, cookie: undefined });
    expect((await travel({ email }, { change: { state: 'ajeno' } })).to).toBe(bad);
    expect((await travel({ email }, { change: { error: 'access_denied' } })).to).toBe('/panel/entrar?google=cancelado');
    expect((await h.call('GET', '/auth/google/callback?code=c&state=s')).headers.location).toBe(bad);
    for (const to of ['https://malo.test', '//malo.test', '/panel//malo.test', '/panelx']) expect((await travel({ email }, { to })).to).toBe('/panel');
    await h.db.user.updateMany({ data: { status: 'SUSPENDED' } });
    expect((await travel({ email })).to).toBe('/panel/entrar?google=otra');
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
  it('la tarjeta trae los plazos en orden y avisa si todo está agotado', async () => {
    const { create } = await catalog();
    const card = async (name: string, variants: object[]) => {
      const { slug } = (await create({ name, variants })).body;
      const { options, available } = (await h.call('GET', '/catalog/products')).body.items.find((p: { slug: string }) => p.slug === slug);
      expect((await h.call('GET', `/catalog/products/${slug}`)).body).toMatchObject({ options, available });
      return { options, available };
    };
    expect(await card('HBO MAX', [{ label: '90 DIAS', price: 35500 }, { label: '30 DIAS', price: 12500, available: false }])).toEqual({ options: ['90 DIAS', '30 DIAS'], available: true });
    expect(await card('HOTEL', [{ label: 'Único', price: null }])).toEqual({ options: [], available: true });
    expect(await card('AGOTADO', [{ label: 'A', price: 1000, available: false }, { label: 'B', price: 2000, available: false }])).toMatchObject({ available: false });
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
  it('el panel cuenta por estado y encuentra lo incompleto, incluidas subcategorías', async () => {
    const { create, category, admin } = await catalog();
    const child = (await h.call('POST', '/admin/catalog/categories', { ...admin, body: { name: 'HIJA', parentId: category.id } })).body;
    await create({ name: 'SIN PRECIO', status: 'DRAFT', categoryId: child.id, imageUrls: ['https://a.co/1.jpg'], variants: [{ label: 'x', price: null }] });
    const list = async (query: string) => (await h.call('GET', `/admin/catalog/products?${query}`, admin)).body;
    expect(await list('category=streaming&status=DRAFT')).toMatchObject({ total: 1, counts: { DRAFT: 1, ACTIVE: 1, ARCHIVED: 0 }, items: [{ name: 'SIN PRECIO' }] });
    expect((await list('issue=no_price')).items.map((p: { name: string }) => p.name)).toEqual(['SIN PRECIO']);
    expect((await list('issue=no_image')).items.map((p: { name: string }) => p.name)).toEqual(['NETFLIX PANTALLA']);
    expect((await list('category=no-existe')).total).toBe(0);
  });
  it('cambia precios en lote y redondea a $100', async () => {
    const { product, admin } = await catalog();
    await h.call('PATCH', '/admin/catalog/products', { cookie: admin.cookie, body: { ids: [product.id], priceChangePercent: 7.3 } });
    expect((await h.call('GET', `/catalog/products/${product.slug}`)).body).toMatchObject({ minPrice: 8600, maxPrice: 16100 });
  });
  it('ordena y muda categorías de una vez, y cuenta lo publicado', async () => {
    const { create, category, admin } = await catalog();
    const add = async (name: string, parentId?: string) => (await h.call('POST', '/admin/catalog/categories', { ...admin, body: { name, parentId } })).body;
    const [a, b, games] = [await add('A', category.id), await add('B', category.id), await add('JUEGOS')];
    await create({ name: 'BORRADOR', status: 'DRAFT', categoryId: a.id });
    const order = (body: object) => h.call('PUT', '/admin/catalog/categories/order', { ...admin, body });
    expect((await order({ parentId: category.id, ids: [b.id, a.id] })).status).toBe(204);
    const list = async () => (await h.call('GET', '/admin/catalog/categories', admin)).body as { id: string; name: string; parentId: string | null; published: number; _count: { products: number } }[];
    expect((await list()).filter((c) => c.parentId === category.id).map((c) => c.name)).toEqual(['B', 'A']);
    expect((await list()).find((c) => c.id === a.id)).toMatchObject({ published: 0, _count: { products: 1 } });
    expect((await list()).find((c) => c.id === category.id)).toMatchObject({ published: 1 });
    expect((await order({ parentId: games.id, ids: [a.id] })).status).toBe(204);
    expect((await list()).find((c) => c.id === a.id)!.parentId).toBe(games.id);
    expect((await order({ parentId: a.id, ids: [b.id, games.id] })).status).toBe(400);
    expect((await list()).find((c) => c.id === b.id)!.parentId).toBe(category.id);
    expect((await order({ parentId: null, ids: [a.id, a.id] })).status).toBe(400);
    expect((await order({ parentId: null, ids: [crypto.randomUUID()] })).status).toBe(404);
    expect((await h.call('PUT', '/admin/catalog/categories/order', { body: { parentId: null, ids: [a.id] } })).status).toBe(401);
    // El mismo nombre en otra línea no choca con el primero
    expect((await add('B', games.id)).slug).toBe('juegos-b');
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
    const spy = vi.spyOn(h.db.product, 'findMany').mockRejectedValue(new Error('password=secreto'));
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
  it('consulta sin nombre ni cuenta, y al dueño le queda el registro', async () => {
    const { product, admin } = await catalog();
    const res = await h.call('POST', '/orders', { body: { idempotencyKey: randomUUID(), items: [{ variantId: product.variants[0].id, quantity: 1 }] } });
    expect(res.status).toBe(201);
    expect(new URL(res.body.whatsappUrl).searchParams.get('text')).toMatch(/^Hola ATHENEA\+\. Me interesa/);
    // Otra de hace 10 días: cuenta en el mes, no en la semana
    const old = await h.call('POST', '/orders', { body: { idempotencyKey: randomUUID(), items: [{ variantId: product.variants[0].id, quantity: 1 }] } });
    await h.db.order.update({ where: { code: old.body.code }, data: { createdAt: new Date(Date.now() - 10 * 86_400_000) } });
    const list = async (query = '') => (await h.call('GET', `/admin/orders${query}`, admin)).body;
    const today = await list('?period=TODAY');
    expect(today).toMatchObject({ total: 1, counts: { TODAY: 1, WEEK: 1, MONTH: 2, ALL: 2 }, topProducts: [{ name: 'NETFLIX PANTALLA', count: 1 }] });
    expect(today.items.map((o: { code: string }) => o.code)).toEqual([res.body.code]);
    expect(await list()).toMatchObject({ total: 2, topProducts: [{ name: 'NETFLIX PANTALLA', count: 2 }] });
    const found = async (q: string) => (await h.call('GET', `/admin/orders?q=${q}`, admin)).body.total;
    expect([await found(res.body.code.toLowerCase()), await found('netflix'), await found('nada')]).toEqual([1, 2, 0]);
    expect((await h.call('GET', '/admin/dashboard', admin)).body.orders).toEqual({ TODAY: 1, WEEK: 1, MONTH: 2, ALL: 2 });
  });
  it('el gráfico cuenta por día, compara con el periodo anterior y dice qué línea mueve', async () => {
    const { product, admin } = await catalog();
    const DAY = 86_400_000, line = await h.db.category.findFirstOrThrow({ where: { parentId: null } });
    // Hoy dos, hace 3 días una, y hace 40 una que solo cuenta para comparar
    for (const ago of [0, 0, 3, 40]) {
      const { body } = await h.call('POST', '/orders', { body: { idempotencyKey: randomUUID(), items: [{ variantId: product.variants[0].id, quantity: 1 }] } });
      await h.db.order.update({ where: { code: body.code }, data: { createdAt: new Date(Date.now() - ago * DAY) } });
    }
    const trend = async (by: string) => (await h.call('GET', `/admin/orders/trend?by=${by}`, admin)).body;
    const days = await trend('DAY');
    expect(days).toMatchObject({ total: 3, previous: 1, lines: [{ name: line.name, count: 3 }], products: [{ name: 'NETFLIX PANTALLA', count: 3 }] });
    expect([days.points.length, days.points.at(-1).count, days.points.at(-4).count]).toEqual([30, 2, 1]);
    expect(await trend('MONTH')).toMatchObject({ total: 4, previous: 0 });
    expect((await h.call('GET', '/admin/orders/trend')).status).toBe(401);
    // Si el producto se borra, su consulta sigue contando
    await h.call('DELETE', `/admin/catalog/products/${product.id}`, admin);
    expect((await trend('WEEK')).lines).toEqual([{ name: null, count: 4 }]);
  });
});

describe('carga masiva', () => {
  const HEAD = 'sku;nombre;categoria;variante;precio;descripcion\n';
  const upload = async (csv: string, cookie: string) => h.upload('/admin/imports', cookie, 'productos.csv', csv);
  const apply = (id: string) => h.app.get(ImportsService).apply(id);

  it('vista previa, confirmación y aplicación por el proceso de tareas real', async () => {
    const admin = await h.admin();
    const { body: job } = await upload(`${HEAD}N1;NETFLIX;DIGITAL > STREAMING;30 DIAS;$ 8.000;Pantalla\nN1;NETFLIX;DIGITAL > STREAMING;60 DIAS;15000;Pantalla\nH1;HOTEL;VIAJES;;;`, admin.cookie);
    expect(job).toMatchObject({ status: 'READY', summary: { rows: 3, products: 2, created: 2, updated: 0, newCategories: ['DIGITAL > STREAMING', 'VIAJES'] } });
    expect(await h.db.product.count()).toBe(0);
    const worker = await NestFactory.createApplicationContext(WorkerModule, { logger: false });
    try {
      const both = await Promise.all([1, 2].map(() => h.call('POST', `/admin/imports/${job.id}/confirm`, { cookie: admin.cookie })));
      expect(both.map((r) => r.status).sort()).toEqual([202, 409]);
      await vi.waitFor(async () => expect((await h.call('GET', `/admin/imports/${job.id}`, { cookie: admin.cookie })).body.status).toBe('DONE'), { timeout: 10_000, interval: 50 });
    } finally { await worker.close(); }
    // El proceso de tareas es otro: esta API se entera en medio segundo
    await new Promise((r) => setTimeout(r, 550));
    const { items } = (await h.call('GET', '/catalog/products?sort=name')).body;
    expect(items).toMatchObject([{ name: 'HOTEL', minPrice: null }, { name: 'NETFLIX', minPrice: 8000, maxPrice: 15000, category: { slug: 'streaming' } }]);
  });
  it('con un solo error no se puede confirmar', async () => {
    const admin = await h.admin();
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
    const admin = await h.admin();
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
    const admin = await h.admin();
    const file = await h.call('GET', '/admin/imports/template', { cookie: admin.cookie });
    expect((await h.upload('/admin/imports', admin.cookie, 'p.xlsx', file.raw)).body).toMatchObject({ status: 'READY', summary: { products: 2 } });
  });
  it('rechaza archivos dañados, ajenos o gigantes', async () => {
    const { cookie } = await h.admin();
    expect((await h.upload('/admin/imports', cookie, 'a.exe', 'x')).status).toBe(400);
    expect((await h.upload('/admin/imports', cookie, 'a.xlsx', 'no soy excel')).status).toBe(400);
    expect((await h.upload('/admin/imports', cookie, 'a.csv', Buffer.alloc(11 * 1024 * 1024, 'a'))).status).toBe(413);
  });
  it('si la cola falla, la carga queda lista para reintentar', async () => {
    const admin = await h.admin();
    const { body } = await upload(`${HEAD}N1;A;NUEVA;;1000;`, admin.cookie);
    const spy = vi.spyOn(h.app.get(getQueueToken('catalog-import'), { strict: false }), 'add').mockRejectedValue(new Error('caído'));
    try { expect((await h.call('POST', `/admin/imports/${body.id}/confirm`, { cookie: admin.cookie })).status).toBe(503); } finally { spy.mockRestore(); }
    expect((await h.db.importJob.findFirstOrThrow()).status).toBe('READY');
  });
  it('si la cola no responde, corta a los 3 s en vez de colgarse', async () => {
    const admin = await h.admin();
    const { body } = await upload(`${HEAD}N1;A;NUEVA;;1000;`, admin.cookie);
    const spy = vi.spyOn(h.app.get(getQueueToken('catalog-import'), { strict: false }), 'add').mockReturnValue(new Promise(() => undefined));
    const start = Date.now();
    try { expect((await h.call('POST', `/admin/imports/${body.id}/confirm`, { cookie: admin.cookie })).status).toBe(503); } finally { spy.mockRestore(); }
    expect(Date.now() - start).toBeLessThan(5000);
    expect((await h.db.importJob.findFirstOrThrow()).status).toBe('READY');
  });
  it('el proceso de tareas retoma al arrancar lo que quedó a medias', async () => {
    const admin = await h.admin();
    const { body } = await upload(`${HEAD}N1;A;NUEVA;;1000;`, admin.cookie);
    await h.db.importJob.update({ where: { id: body.id }, data: { status: 'QUEUED' } });
    const worker = await NestFactory.createApplicationContext(WorkerModule, { logger: false });
    try { await vi.waitFor(async () => expect(await h.db.product.count()).toBe(1), { timeout: 10_000, interval: 50 }); } finally { await worker.close(); }
  });
});

describe('capacitaciones', () => {
  it('se ven completas sin cuenta; lo no publicado, no', async () => {
    const admin = await h.admin();
    const as = { cookie: admin.cookie };
    const course = (await h.call('POST', '/admin/training/courses', { ...as, body: { title: 'Cómo vender más', published: true } })).body;
    const add = async (title: string) => (await h.call('POST', `/admin/training/courses/${course.id}/lessons`, { ...as, body: { title, body: 'CONTENIDO', videoId: randomUUID(), durationSeconds: 60 } })).body;
    const [one, two] = [await add('Uno'), await add('Dos')];
    const outline = await h.call('GET', '/training/courses/como-vender-mas');
    expect(outline.body.lessons.map((l: { title: string }) => l.title)).toEqual(['Uno', 'Dos']);
    expect(JSON.stringify(outline.body)).not.toMatch(/CONTENIDO|videoId|videoUrl|token/);
    expect((await h.call('GET', '/training/courses')).body[0].lessons).toMatchObject([{ title: 'Uno', kind: 'video', durationSeconds: 60 }, { title: 'Dos', kind: 'video', durationSeconds: 60 }]);

    const lesson = await h.call('GET', `/training/lessons/${one.id}`);
    expect(lesson.body).toMatchObject({ body: 'CONTENIDO', videoUrl: expect.stringContaining('token=') });
    expect(lesson.headers['cache-control']).toBe('private, no-store');
    await h.call('PUT', `/admin/training/courses/${course.id}/lessons/order`, { ...as, body: { ids: [two.id, one.id] } });
    expect((await h.call('GET', '/training/courses/como-vender-mas')).body.lessons[0].title).toBe('Dos');
    await h.call('PUT', `/admin/training/courses/${course.id}`, { ...as, body: { title: 'x', published: false } });
    expect((await h.call('GET', `/training/lessons/${one.id}`)).status).toBe(404);
  });
  it('una lección es un video, de Bunny o YouTube, o una guía en PDF', async () => {
    const as = await h.admin();
    const course = (await h.call('POST', '/admin/training/courses', { ...as, body: { title: 'Biblioteca', published: true } })).body;
    const add = (body: object) => h.call('POST', `/admin/training/courses/${course.id}/lessons`, { ...as, body });
    const guide = (await add({ title: 'Guía de garantías', documentUrl: 'https://cdn.test/media/guia.pdf' })).body;
    const video = (await add({ title: 'Video', videoId: 'aqz-KE-bpKQ' })).body;
    expect((await add({ title: 'Malo', videoId: 'no es un video' })).status).toBe(400);
    expect((await add({ title: 'Malo', documentUrl: 'javascript:alert(1)' })).status).toBe(400);
    expect((await h.call('GET', '/training/courses/biblioteca')).body.lessons).toMatchObject([
      { title: 'Guía de garantías', kind: 'guide', thumbUrl: null, hasDocument: true }, { title: 'Video', kind: 'video', thumbUrl: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg' },
    ]);
    expect((await h.call('GET', `/training/lessons/${guide.id}`)).body).toMatchObject({ videoUrl: null, documentUrl: 'https://cdn.test/media/guia.pdf' });
    expect((await h.call('GET', `/training/lessons/${video.id}`)).body.videoUrl).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/aqz-KE-bpKQ/);
  });
});

describe('quién ve las capacitaciones y qué opina', () => {
  const setup = async (published = true) => {
    const as = await h.admin();
    const course = (await h.call('POST', '/admin/training/courses', { ...as, body: { title: 'Vender', published } })).body;
    const add = async (title: string) => (await h.call('POST', `/admin/training/courses/${course.id}/lessons`, { ...as, body: { title, body: 'x' } })).body.id as string;
    return { as, course, lessons: [await add('Uno'), await add('Dos')] as const, stats: async () => (await h.call('GET', '/admin/training/stats', as)).body };
  };
  const visit = (lesson: string, visitor: string, done = false) => h.call('POST', `/training/lessons/${lesson}/visit`, { body: { visitor, done } });

  it('cada persona cuenta una vez por pieza, y termina la capacitación cuando termina todas', async () => {
    const { course, lessons: [one, two], stats } = await setup(), [ana, luis] = [randomUUID(), randomUUID()];
    expect((await stats()).courses[course.id]).toMatchObject({ people: 0, finished: 0, answers: 0, score: null });
    // Terminar primero y volver a abrir después no borra que terminó
    for (const [lesson, who, done] of [[one, ana, false], [one, ana, true], [one, ana, false], [two, ana, true], [one, luis, false]] as const) expect((await visit(lesson, who, done)).status).toBe(204);
    expect(await stats()).toMatchObject({ people: 2, courses: { [course.id]: { people: 2, finished: 1, recent: 2, lessons: { [one]: { people: 2, finished: 1 }, [two]: { people: 1, finished: 1 } } } } });
    // Las llegadas simultáneas de la misma persona tampoco se duplican
    await Promise.all(Array.from({ length: 10 }, (_, i) => visit(two, luis, i % 2 === 0)));
    expect((await stats()).courses[course.id]).toMatchObject({ people: 2, lessons: { [two]: { people: 2, finished: 2 } } });
  });
  it('de algo sin publicar, borrado o mal pedido no cuenta nada', async () => {
    const { course, lessons: [one], stats } = await setup(false);
    expect((await visit(one, randomUUID())).status).toBe(204);
    expect((await visit(randomUUID(), randomUUID())).status).toBe(204);
    expect((await visit(one, 'ana')).status).toBe(400);
    expect((await stats()).courses[course.id].people).toBe(0);
    expect((await h.call('POST', `/training/courses/${course.id}/survey`, { body: { visitor: randomUUID(), answers: { sirvio: 5 } } })).status).toBe(404);
    for (const path of ['stats', `courses/${course.id}/survey`]) expect((await h.call('GET', `/admin/training/${path}`)).status).toBe(401);
  });
  it('la encuesta nace lista, se responde una vez por persona y el dueño ve los resultados', async () => {
    const { as, course, stats } = await setup(), ana = randomUUID();
    const answer = (visitor: string, answers: object) => h.call('POST', `/training/courses/${course.id}/survey`, { body: { visitor, answers } });
    expect((await h.call('GET', '/training/courses/vender')).body.survey.map((q: { id: string }) => q.id)).toEqual(['sirvio', 'listo', 'falto']);
    expect((await answer(ana, { sirvio: 2 })).status).toBe(204);
    expect((await answer(ana, { sirvio: 5, listo: 'Todavía no', falto: '  Los precios ', otra: 'x' })).status).toBe(204);
    expect((await answer(randomUUID(), { sirvio: 4, listo: 'Una opción inventada' })).status).toBe(204);
    for (const bad of [{}, { otra: 'x' }, { sirvio: 9 }, { listo: 5 }, { constructor: 'x' }, { falto: '' }]) expect((await answer(randomUUID(), bad)).status).toBe(400);
    const { body } = await h.call('GET', `/admin/training/courses/${course.id}/survey`, as);
    expect(body).toMatchObject({ total: 2, questions: { sirvio: { counts: { 4: 1, 5: 1 } }, listo: { counts: { 'Todavía no': 1 } }, falto: { written: 1, texts: [{ text: 'Los precios' }] } } });
    expect((await stats()).courses[course.id]).toMatchObject({ answers: 2, score: 4.5 });
  });
  it('el dueño cambia las preguntas o las quita; guardar sin mandarlas no las borra', async () => {
    const { as, course } = await setup();
    const save = (body: object) => h.call('PUT', `/admin/training/courses/${course.id}`, { ...as, body: { title: 'Vender', published: true, ...body } });
    const now = async () => (await h.call('GET', '/training/courses/vender')).body.survey.length;
    const pick = { id: 'a', kind: 'choice', text: '¿Cuál?', options: ['Uno', 'Dos'] };
    expect((await save({})).status).toBe(200); expect(await now()).toBe(3);
    expect((await save({ survey: [pick] })).status).toBe(200); expect(await now()).toBe(1);
    for (const survey of [[pick, pick], [{ ...pick, options: ['Uno', 'Uno'] }], [{ ...pick, options: ['Uno'] }], [{ ...pick, kind: 'otra' }]]) expect((await save({ survey })).status).toBe(400);
    expect((await save({ survey: [] })).status).toBe(200); expect(await now()).toBe(0);
  });
  it('el panel puede ver un video antes de guardarlo; de afuera, no', async () => {
    const as = await h.admin();
    expect((await h.call('GET', '/admin/media/videos/aqz-KE-bpKQ', as)).body).toMatchObject({ url: expect.stringContaining('/embed/aqz-KE-bpKQ'), thumbUrl: expect.stringContaining('aqz-KE-bpKQ') });
    expect((await h.call('GET', '/admin/media/videos/esto-no-es-un-video', as)).status).toBe(400);
    expect((await h.call('GET', '/admin/media/videos/aqz-KE-bpKQ')).status).toBe(401);
  });
  it('las capacitaciones se ordenan y guardar una no la mueve', async () => {
    const as = await h.admin(), ids: string[] = [];
    for (const title of ['A', 'B', 'C']) ids.push((await h.call('POST', '/admin/training/courses', { ...as, body: { title, published: true } })).body.id);
    const names = async () => (await h.call('GET', '/training/courses')).body.map((c: { title: string }) => c.title).join('');
    expect(await names()).toBe('ABC');
    expect((await h.call('PUT', '/admin/training/courses/order', { ...as, body: { ids: [ids[2], ids[0], ids[1]] } })).status).toBe(204);
    expect(await names()).toBe('CAB');
    await h.call('PUT', `/admin/training/courses/${ids[1]}`, { ...as, body: { title: 'D', published: true } });
    expect(await names()).toBe('CAD');
    for (const wrong of [[ids[0]], [ids[0], ids[0], ids[1]]]) expect((await h.call('PUT', '/admin/training/courses/order', { ...as, body: { ids: wrong } })).status).toBe(400);
  });
});

describe('sesiones en línea', () => {
  const session = { title: 'Cómo vender streaming', startsAt: '2099-01-07T19:00:00-05:00', minutes: 60, joinUrl: 'https://meet.google.com/abc-defg-hij' };

  it('el dueño la programa y aparece sin cuenta; repetirla crea una por semana a la misma hora', async () => {
    const { cookie } = await h.admin();
    expect((await h.call('GET', '/training/live')).body).toEqual([]);
    expect((await h.call('POST', '/admin/training/live', { cookie, body: { ...session, weeks: 3 } })).body).toHaveLength(3);
    const list = (await h.call('GET', '/training/live')).body;
    expect(list.map((s: { startsAt: string }) => s.startsAt)).toEqual(['2099-01-08T00:00:00.000Z', '2099-01-15T00:00:00.000Z', '2099-01-22T00:00:00.000Z']);
    expect(list[0]).toMatchObject({ title: session.title, minutes: 60, joinUrl: session.joinUrl, host: null });
    expect((await h.call('PUT', `/admin/training/live/${list[0].id}`, { cookie, body: { ...session, title: 'Nuevo título' } })).status).toBe(200);
    expect((await h.call('DELETE', `/admin/training/live/${list[1].id}`, { cookie })).status).toBe(204);
    expect((await h.call('GET', '/training/live')).body.map((s: { title: string }) => s.title)).toEqual(['Nuevo título', session.title]);
  });

  it('las de una serie se cambian o se borran juntas, solo de ahí en adelante', async () => {
    const { cookie } = await h.admin(), all = async () => (await h.call('GET', '/admin/training/live', { cookie })).body as { id: string; title: string; startsAt: string; joinUrl: string }[];
    await h.call('POST', '/admin/training/live', { cookie, body: { ...session, joinUrl: null, weeks: 4 } });
    await h.call('POST', '/admin/training/live', { cookie, body: { ...session, title: 'Otra', startsAt: '2099-01-20T10:00:00-05:00' } });
    const second = (await all())[1]!;
    // Un día y media hora más tarde, con enlace: las dos que siguen se corren igual; la primera y la de otra serie, no
    expect((await h.call('PUT', `/admin/training/live/${second.id}`, { cookie, body: { ...session, title: 'Nueva', startsAt: '2099-01-15T19:30:00-05:00', following: true } })).status).toBe(200);
    expect((await all()).map((s) => [s.title, s.startsAt.slice(0, 16), Boolean(s.joinUrl)])).toEqual([
      [session.title, '2099-01-08T00:00', false], ['Nueva', '2099-01-16T00:30', true], ['Otra', '2099-01-20T15:00', true], ['Nueva', '2099-01-23T00:30', true], ['Nueva', '2099-01-30T00:30', true],
    ]);
    expect((await h.call('GET', '/training/live')).body[0]).not.toHaveProperty('seriesId');
    // Sin pedirlo, cambia solo esa
    await h.call('PUT', `/admin/training/live/${second.id}`, { cookie, body: { ...session, title: 'Sola', startsAt: second.startsAt } });
    expect((await all()).filter((s) => s.title === 'Sola')).toHaveLength(1);
    expect((await h.call('DELETE', `/admin/training/live/${second.id}?following=true`, { cookie })).status).toBe(204);
    expect((await all()).map((s) => s.title)).toEqual([session.title, 'Otra']);
    expect((await h.call('PUT', `/admin/training/live/${second.id}`, { cookie, body: session })).status).toBe(404);
  });

  it('lo muy viejo sale de la página pero no del panel, y valida la fecha y el enlace', async () => {
    const { cookie } = await h.admin(), day = 86_400_000, at = (days: number) => new Date(Date.now() + days * day).toISOString();
    for (const [title, days] of [['ayer', -2], ['vieja', -60], ['luego', 9], ['pronto', 1]] as const) await h.call('POST', '/admin/training/live', { cookie, body: { ...session, title, startsAt: at(days) } });
    const names = (rows: { title: string }[]) => rows.map((s) => s.title);
    expect(names((await h.call('GET', '/training/live')).body)).toEqual(['ayer', 'pronto', 'luego']);
    expect(names((await h.call('GET', '/admin/training/live', { cookie })).body)).toEqual(['pronto', 'luego', 'ayer', 'vieja']);
    for (const bad of [{ startsAt: 'mañana' }, { startsAt: '2099-01-07T19:00' }, { joinUrl: 'javascript:alert(1)' }, { minutes: 0 }, { weeks: 99 }]) expect((await h.call('POST', '/admin/training/live', { cookie, body: { ...session, ...bad } })).status).toBe(400);
  });
});

describe('pendientes', () => {
  it('se anotan, se mueven, se marcan y se borran; solo el equipo los ve', async () => {
    const { cookie } = await h.admin(), list = async () => (await h.call('GET', '/admin/tasks', { cookie })).body;
    const task = (await h.call('POST', '/admin/tasks', { cookie, body: { title: ' Preparar diapositivas ', day: '2099-01-07' } })).body;
    expect(task).toMatchObject({ title: 'Preparar diapositivas', day: '2099-01-07', time: null, done: false });
    await h.call('POST', '/admin/tasks', { cookie, body: { title: 'Antes', day: '2020-01-01', time: '09:30' } });
    await h.call('POST', '/admin/tasks', { cookie, body: { title: 'Hecho hace años', day: '2020-01-01', done: true } });
    expect((await list()).map((t: { title: string }) => t.title)).toEqual(['Antes', 'Preparar diapositivas']);
    expect((await h.call('PUT', `/admin/tasks/${task.id}`, { cookie, body: { ...task, day: '2099-01-09', time: '15:00', done: true } })).body).toMatchObject({ day: '2099-01-09', time: '15:00', done: true });
    for (const bad of [{ title: '' }, { day: '2099-02-31' }, { day: 'mañana' }, { time: '25:00' }]) expect((await h.call('POST', '/admin/tasks', { cookie, body: { title: 'x', day: '2099-01-07', ...bad } })).status).toBe(400);
    expect((await h.call('GET', '/admin/tasks')).status).toBe(401);
    expect((await h.call('DELETE', `/admin/tasks/${task.id}`, { cookie })).status).toBe(204);
    expect(await list()).toHaveLength(1);
  });
});

describe('referidos', () => {
  const referral = { referrerName: 'Ana', referrerPhone: '300 111 2233', name: 'Luis', phone: '+57 310 222 3344', city: 'Cali', consent: true };

  it('se registra sin cuenta, y repetirlo a la vez no crea otro', async () => {
    const sent = await Promise.all(Array.from({ length: 8 }, () => h.call('POST', '/referrals', { body: referral })));
    expect(new Set(sent.map((r) => r.status))).toEqual(new Set([201]));
    expect(new Set(sent.map((r) => r.body.code)).size).toBe(1);
    expect(sent.filter((r) => !r.body.already)).toHaveLength(1);
    expect(new URL(sent[0]!.body.whatsappUrl).searchParams.get('text')).toBe(`Hola ATHENEA+, soy Ana. Registré a Luis como referido (código ${sent[0]!.body.code}).`);
    expect(await h.db.referral.count()).toBe(1);
  });

  it('exige permiso y teléfonos válidos y distintos', async () => {
    for (const bad of [{ consent: false }, { consent: undefined }, { phone: '123' }, { phone: referral.referrerPhone }, { name: ' ' }]) expect((await h.call('POST', '/referrals', { body: { ...referral, ...bad } })).status).toBe(400);
    expect(await h.db.referral.count()).toBe(0);
  });

  it('el dueño ve quién registró primero a la misma persona, la busca, la avanza y la borra', async () => {
    const { cookie } = await h.admin();
    const first = (await h.call('POST', '/referrals', { body: referral })).body;
    const second = (await h.call('POST', '/referrals', { body: { ...referral, referrerName: 'Beto', referrerPhone: '3009998877' } })).body;
    // A quien registra no se le cuenta que ya estaba: es un dato de otra persona
    expect(second.already).toBe(false);
    const list = (await h.call('GET', '/admin/referrals', { cookie })).body;
    expect(list.items.map((r: { code: string; first: { referrerName: string } | null }) => [r.code, r.first?.referrerName ?? null])).toEqual([[second.code, 'Ana'], [first.code, null]]);
    expect((await h.call('GET', `/admin/referrals?q=${encodeURIComponent('310 222')}`, { cookie })).body.total).toBe(2);
    expect((await h.call('GET', '/admin/referrals?q=beto', { cookie })).body.total).toBe(1);
    expect((await h.call('PATCH', `/admin/referrals/${list.items[0].id}`, { cookie, body: { status: 'JOINED' } })).status).toBe(200);
    expect((await h.call('GET', '/admin/referrals?status=JOINED', { cookie })).body).toMatchObject({ total: 1, counts: { NEW: 1, JOINED: 1 } });
    expect((await h.call('GET', '/admin/dashboard', { cookie })).body.referrals.NEW).toBe(1);
    expect((await h.call('DELETE', `/admin/referrals/${list.items[1].id}`, { cookie })).status).toBe(204);
    expect(await h.db.referral.count()).toBe(1);
  });
});

describe('panel', () => {
  it('edita el sitio, valida y deja rastro sin guardar valores', async () => {
    const { cookie } = await h.admin();
    const put = (key: string, body: unknown) => h.call('PUT', `/admin/site/${key}`, { cookie, body });
    expect((await put('announcement', { enabled: true, text: 'Feliz 2027', background: '#000000', color: '#ffffff' })).status).toBe(200);
    expect((await h.call('GET', '/site')).body.announcement.text).toBe('Feliz 2027');
    expect((await put('announcement', { text: '' })).status).toBe(400);
    expect((await put('__proto__', {})).status).toBe(400);
    const items = await h.db.auditLog.findMany();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ method: 'PUT', path: '/admin/site/announcement', fields: ['enabled', 'text', 'background', 'color'] });
    expect(JSON.stringify(items)).not.toContain('Feliz');
  });
  it('resume el negocio y firma subidas', async () => {
    const { admin } = await catalog();
    expect((await h.call('GET', '/admin/dashboard', admin)).body).toMatchObject({ products: { ACTIVE: 1, noImage: 1, noPrice: 0 } });
    expect((await h.call('POST', '/admin/media/uploads', { ...admin, body: { contentType: 'image/png', size: 5 } })).body.publicUrl).toMatch(/^https:\/\/cdn\.test\/media\/.+\.png$/);
    expect((await h.call('POST', '/admin/media/uploads', { ...admin, body: { contentType: 'text/html', size: 5 } })).status).toBe(400);
  });
  it('salud', async () => expect((await h.call('GET', '/health/ready')).body).toEqual({ database: true, redis: true }));
});
