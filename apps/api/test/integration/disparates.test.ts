import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { USUAL } from '@athenea/contracts';
import { startApp, type Harness, type Method } from './harness.js';

/** Lo peor que puede llegar, en cada campo de cada ruta. Nada de esto puede tumbar la API: o se rechaza, o se guarda limpio. */
const KEY = 'llave-del-bot-solo-para-estas-pruebas';
let h: Harness, bot: Server;
// Con llaves de mentira, para que las puertas del bot y del asistente también se prueben por dentro
beforeAll(async () => {
  bot = createServer((req, res) => { req.resume(); res.end('{}'); });
  await new Promise<void>((r) => { bot.listen(0, '127.0.0.1', r); });
  Object.assign(process.env, { BOT_KEY: KEY, BOT_URL: `http://127.0.0.1:${(bot.address() as AddressInfo).port}`, ANTHROPIC_API_KEY: 'de-mentira', ANTHROPIC_BASE_URL: 'http://127.0.0.1:9', CHAT_PER_DAY: '100000' }); h = await startApp(); await h.reset();
});
afterAll(async () => { for (const k of ['BOT_KEY', 'BOT_URL', 'ANTHROPIC_API_KEY', 'ANTHROPIC_BASE_URL', 'CHAT_PER_DAY']) delete process.env[k]; await h.app.close(); bot.close(); });

const ODD: unknown[] = ['a\0b', 'x\ud800y', '\0', '', ' ', '🚀'.repeat(300), 'ñ'.repeat(70_000), "'; DROP TABLE orders; --", '%_\\', '__proto__', '<script>', '../../etc', '‮abc', null, true, -1, 0, 1.5, 1e308, 2 ** 31, 2 ** 53, [], [[]], {}, { toString: 1 }, '0000-01-01T00:00:00Z', '9999-12-31T23:59:59Z', '2026-02-31', 'https://a.co/a\0b', 'javascript:alert(1)'];
const ip = () => `10.${Array.from({ length: 3 }, () => Math.floor(Math.random() * 255)).join('.')}`;

/** El mismo cuerpo con cada hoja cambiada por `odd`, y con cada hoja quitada. */
function* twisted(value: unknown, odd: unknown): Generator<unknown> {
  yield odd;
  if (typeof value !== 'object' || value === null) return;
  for (const key of Object.keys(value)) {
    const swap = (v: unknown) => (Array.isArray(value) ? value.map((old, i) => (String(i) === key ? v : old)) : { ...value, [key]: v });
    for (const inner of twisted((value as Record<string, unknown>)[key], odd)) yield swap(inner);
  }
}

async function send(calls: { method: Method; url: string; body?: unknown; cookie?: string; headers?: Record<string, string> }[]) {
  const bad: string[] = [], seen = new Map<number, number>();
  for (let i = 0; i < calls.length; i += 40) {
    await Promise.all(calls.slice(i, i + 40).map(async ({ method, url, ...rest }) => {
      const { status, body } = await h.call(method, url, { ...rest, headers: { 'x-bot-key': KEY, ...rest.headers }, ip: ip() });
      seen.set(status, (seen.get(status) ?? 0) + 1);
      if (status >= 500 && !(status === 503 && url.startsWith('/admin/media'))) bad.push(`${status} ${method} ${url.slice(0, 80)} ${JSON.stringify(rest.body)?.slice(0, 160)} -> ${JSON.stringify(body)}`);
    }));
  }
  return { bad, seen };
}

it('ningún cuerpo absurdo tumba ninguna ruta', async () => {
  const { cookie, id: me } = await h.admin(), post = async (url: string, body: unknown) => (await h.call('POST', url, { cookie, body })).body;
  const category = (await post('/admin/catalog/categories', { name: 'C' })).id;
  const variants = [{ label: 'a', price: 1000, available: true, sku: 'P-2', supplier: 'Uno', warehouse: 'CALI' }], product = { name: 'P', sku: 'P-1', description: 'd', categoryId: category, optionName: 'PLAZO', imageUrls: ['https://a.co/a.jpg'], status: 'ACTIVE', position: 1, variants };
  const saved = await post('/admin/catalog/products', product);
  const course = await post('/admin/training/courses', { title: 'T', published: true }), lesson = await post(`/admin/training/courses/${course.id}/lessons`, { title: 'L' });
  const live = (await post('/admin/training/live', { title: 'S', startsAt: '2030-01-01T10:00:00Z', minutes: 60 }))[0], task = await post('/admin/tasks', { title: 'x', day: '2026-01-01' });
  const referral = { referrerName: 'Ana', referrerPhone: '3001112233', name: 'Luis', phone: '3102223344', city: 'Cali', note: 'n', consent: true };
  await post('/referrals', referral);
  const referralId = (await h.db.referral.findFirstOrThrow()).id;
  const applicant = { name: 'Ana', phone: '3001112233', document: '1.234.567', answers: { ganancia: 'De un sueldo fijo', pago: 'El viernes de la semana siguiente', credito: 'Nada' }, visitor: randomUUID(), consent: true };
  await post('/applicants', applicant);
  const applicantId = (await h.db.applicant.findFirstOrThrow()).id;
  const courseBody = { title: 'T', slug: 't', description: 'd', coverUrl: 'https://a.co/a.jpg', published: true, position: 1, initial: true }, lessonBody = { title: 'L', summary: 's', body: 'b', videoId: 'dQw4w9WgXcQ', documentUrl: 'https://a.co/a.pdf', durationSeconds: 3, resources: [{ title: 'r', url: 'https://a.co' }] };
  const session = { title: 'S', description: 'd', host: 'h', startsAt: '2030-01-01T10:00:00Z', minutes: 60, joinUrl: 'https://a.co' };
  const batch = (await h.upload('/admin/imports', cookie, 'p.csv', 'SKU;CATEGORIA;NOMBRE;BODEGA;PRECIO\nAT1;Aseo;Trapero;CALI;1000')).body.id;
  const report = async () => (await h.upload('/bot/lista', '', 'dropi.csv', 'SKU;CATEGORIA;NOMBRE;BODEGA;PRECIO\nAT9;Aseo;Balde;CALI;1000', 'text/csv', { 'x-bot-key': KEY })).body.report as string;
  // Una tanda ya aprobada, para tener qué deshacer
  await h.db.category.create({ data: { slug: 'tienda', name: 'TIENDA' } });
  const applied = (await post('/admin/assistant/decisions', { report: await report(), approve: true, kind: 'new' })).batch, list = await report();
  const supportRes = await h.call('POST', '/support/session', { body: { document: '1234567', phone: applicant.phone } });
  const supportCookie = h.cookieOf(supportRes.headers);
  const supportThread = (await h.db.supportThread.findFirstOrThrow()).id;
  const orderKey = randomUUID();
  const supportOrderRes = await post('/orders', { idempotencyKey: orderKey, items: [{ variantId: saved.variants[0].id, quantity: 1 }] });
  const supportOrder = (await h.db.order.findFirstOrThrow({ where: { code: supportOrderRes.code } })).id;
  const supportLicense = (await h.db.license.create({ data: { document: '1234567', name: 'Netflix', startsOn: new Date('2027-01-01') } })).id;
  const bothCookies = `${cookie}; ${supportCookie}`;
  /** Un cuerpo válido por ruta. Una ruta nueva sin el suyo rompe esta prueba. */
  const BODIES: Record<string, [url: string, body: unknown][]> = {
    'POST /orders': [['/orders', { idempotencyKey: randomUUID(), items: [{ variantId: saved.variants[0].id, quantity: 1 }] }]],
    'POST /applicants': [['/applicants', applicant]],
    'POST /applicants/known': [['/applicants/known', { document: '1.234.567' }]],
    'PATCH /admin/applicants/:id': [[`/admin/applicants/${applicantId}`, { status: 'JOINED' }]],
    'POST /referrals': [['/referrals', referral]],
    'POST /training/lessons/:id/visit': [[`/training/lessons/${lesson.id}/visit`, { visitor: randomUUID(), done: true }]],
    'POST /training/courses/:id/survey': [[`/training/courses/${course.id}/survey`, { visitor: randomUUID(), answers: { sirvio: 3, listo: 'Sí', falto: 'nada' } }]],
    'POST /auth/login': [['/auth/login', { code: 'x' }]],
    'POST /auth/code': [['/auth/code', { current: 'malo' }]],
    'PUT /auth/profile': [['/auth/profile', { name: 'Ana' }]],
    'PUT /auth/preferences': [['/auth/preferences', USUAL]],
    'PUT /auth/photo': [['/auth/photo', { image: '/9j/AAAA' }]],
    'POST /admin/catalog/products': [['/admin/catalog/products', { ...product, sku: 'P-2' }]],
    'PATCH /admin/catalog/products': [['/admin/catalog/products', { ids: [saved.id], status: 'ACTIVE', categoryId: category, priceChangePercent: 10 }]],
    'PUT /admin/catalog/products/:id': [[`/admin/catalog/products/${saved.id}`, { ...product, reviewed: true }]],
    'PUT /admin/catalog/products/:id/review': [[`/admin/catalog/products/${saved.id}/review`, { reviewed: true }]],
    'PUT /admin/catalog/photos': [['/admin/catalog/photos', { items: [{ sku: 'P-1', imageUrls: ['https://a.co/b.jpg'] }] }]],
    'POST /admin/imports/photos': [['/admin/imports/photos', { names: ['P-1.jpg'] }]],
    'POST /admin/imports/:id/photos': [[`/admin/imports/${batch}/photos`, { names: ['AT1.jpg'] }]],
    'PUT /admin/imports/:id/products': [[`/admin/imports/${batch}/products`, { items: [{ sku: 'AT1', imageUrls: ['https://a.co/b.jpg'], skipped: true }] }]],
    'POST /admin/people': [['/admin/people', { name: 'Ana' }]],
    'POST /admin/catalog/categories': [['/admin/catalog/categories', { name: 'H', slug: 'h', description: 'd', imageUrl: 'https://a.co', parentId: category, position: 1, isActive: true }]],
    'PUT /admin/catalog/categories/:id': [[`/admin/catalog/categories/${category}`, { name: 'C', description: 'd', parentId: null, position: 0, isActive: true }]],
    'PUT /admin/catalog/categories/order': [['/admin/catalog/categories/order', { parentId: null, ids: [category] }]],
    'PUT /admin/training/courses/order': [['/admin/training/courses/order', { ids: [course.id] }]],
    'PUT /admin/training/courses/:id/lessons/order': [[`/admin/training/courses/${course.id}/lessons/order`, { ids: [lesson.id] }]],
    'POST /admin/training/courses': [['/admin/training/courses', { ...courseBody, slug: 'otro' }]],
    'PUT /admin/training/courses/:id': [[`/admin/training/courses/${course.id}`, courseBody]],
    'POST /admin/training/courses/:id/lessons': [[`/admin/training/courses/${course.id}/lessons`, lessonBody]],
    'PUT /admin/training/lessons/:id': [[`/admin/training/lessons/${lesson.id}`, lessonBody]],
    'POST /admin/training/live': [['/admin/training/live', { ...session, weeks: 2 }]],
    'PUT /admin/training/live/:id': [[`/admin/training/live/${live.id}`, { ...session, following: true }]],
    'POST /admin/tasks': [['/admin/tasks', { title: 't', day: '2026-01-01', time: '10:00', done: false }]],
    'PUT /admin/tasks/:id': [[`/admin/tasks/${task.id}`, { title: 't', day: '2026-01-01', time: null, done: true }]],
    'PATCH /admin/referrals/:id': [[`/admin/referrals/${referralId}`, { status: 'JOINED' }]],
    'POST /admin/assistant/decisions': [['/admin/assistant/decisions', { report: list, approve: false, kind: 'gone', supplier: 'x', ids: [randomUUID()], odd: false }]],
    'POST /admin/assistant/undo': [['/admin/assistant/undo', { batch: applied }]],
    'POST /admin/assistant/talk': [['/admin/assistant/talk', { text: 'x', option: 'menu' }]],
    'POST /admin/assistant/talk/ask': [['/admin/assistant/talk/ask', { text: 'x' }]],
    'POST /bot/respuesta': [['/bot/respuesta', { report: list, approve: false, by: 'Ana', de: `panel-${me}` }]],
    'POST /bot/mensaje': [['/bot/mensaje', { id: randomUUID(), a: `panel-${me}`, tipo: 'list', payload: { header: { text: 'x' }, body: { text: 'x' }, action: { buttons: [{ reply: { id: 'x', title: 'x' } }], sections: [{ rows: [{ id: 'x', title: 'x', description: 'x' }] }] } }, sigue: false, doc: { fmt: 'empresa', total: 1, titulo: 'x', entero: true } }]],
    'POST /support/session': [['/support/session', { document: '1.234.567', phone: '300 111 2233', helpWithoutRegistration: false }]],
    'POST /support/messages': [['/support/messages', { text: 'Comisiones y pagos' }]],
    'POST /support/orders/claim': [['/support/orders/claim', { idempotencyKey: orderKey }]],
    'POST /admin/support/:id/reply': [[`/admin/support/${supportThread}/reply`, { text: 'Hola, te atiendo ahora.' }]],
    'PATCH /admin/support/:id/status': [[`/admin/support/${supportThread}/status`, { status: 'IN_PROGRESS' }]],
    'PATCH /admin/support/orders/:orderId/status': [[`/admin/support/orders/${supportOrder}/status`, { status: 'CONFIRMED', note: 'Confirmado' }]],
    'POST /admin/support/:id/licenses': [[`/admin/support/${supportThread}/licenses`, { name: 'Netflix', plan: 'Perfil 1', expiresOn: '2099-01-31' }]],
    'PATCH /admin/support/licenses/:licenseId': [[`/admin/support/licenses/${supportLicense}`, { status: 'SUSPENDED', expiresOn: null }]],
    'POST /admin/support/:id/orders/link': [[`/admin/support/${supportThread}/orders/link`, { code: supportOrderRes.code }]],
  };
  const NO_BODY = new Set(['POST /auth/logout', 'POST /support/logout', 'POST /support/messages/upload', 'POST /admin/support/:id/upload', 'POST /admin/people/:id/code', 'POST /admin/imports', 'POST /admin/imports/:id/confirm', 'POST /admin/media/uploads', 'POST /bot/lista', 'POST /admin/assistant/talk/restart', 'POST /admin/assistant/talk/:id/compare', 'POST /admin/assistant/talk/:id/import']);
  const missing = h.routes().filter((r) => !['GET', 'DELETE'].includes(r.method)).map((r) => `${r.method} ${r.path}`).filter((r) => !(r in BODIES) && !NO_BODY.has(r));
  expect(missing).toEqual([]);

  const calls = Object.entries(BODIES).flatMap(([route, list]) => list.flatMap(([url, body]) => ODD.flatMap((odd) => [...twisted(body, odd)].map((twist) => ({ method: route.split(' ')[0] as Method, url, body: twist, cookie: bothCookies })))));
  // Primero, bien: el cuerpo del que parte cada disparate sí sirve
  for (const [route, list] of Object.entries(BODIES)) if (!route.includes('/auth/')) for (const [url, body] of list) expect((await h.call(route.split(' ')[0] as Method, url, { body, cookie: bothCookies, headers: { 'x-bot-key': KEY } })).status, route).toBeLessThan(300);
  const { bad, seen } = await send(calls);
  expect(bad).toEqual([]);
  expect(calls.length).toBeGreaterThan(4_000);
  expect(seen.get(400)).toBeGreaterThan(2_000);
  // Son miles de peticiones: en un equipo ocupado tardan
}, 180_000);

it('ninguna dirección absurda tumba ninguna ruta', async () => {
  const { cookie } = await h.admin();
  const ids = ['%00', '%', '%ff', '..%2f..', 'x'.repeat(300), '-1', '0', randomUUID(), 'null', '%F0%9F%9A%80', "'"], values = ['%00', '%25%5F%5C', 'x'.repeat(5_000), '-1', '1e3', '0x10', 'NaN', '__proto__', '', '%F0%9F%9A%80', '999999999999999999999', '10000'];
  const names = ['q', 'page', 'pageSize', 'sort', 'category', 'status', 'issue', 'period', 'by', 'following', 'after', 'section', 'warehouse', 'supplier', 'show', 'constructor', 'q[]', 'q[a]'];
  const calls = h.routes().filter((r) => ['GET', 'DELETE'].includes(r.method)).flatMap(({ method, path }) => {
    const plain = path.replace(/:\w+/g, randomUUID());
    return [...(path.includes(':') ? ids.map((id) => path.replace(/:\w+/g, () => id)) : []), ...(method === 'GET' ? names.flatMap((n) => [...values.map((v) => `${plain}?${n}=${v}`), `${plain}?${n}=1&${n}=2`]) : [])].map((url) => ({ method, url, cookie }));
  }).filter((c) => !c.url.startsWith('/health/') && !c.url.startsWith('/admin/imports/export') && !c.url.startsWith('/admin/imports/template') && !(c.method === 'DELETE' && c.url === '/auth/photo'));
  const { bad } = await send(calls);
  expect(bad).toEqual([]);
  expect(calls.length).toBeGreaterThan(2_000);
}, 60_000);

it('un cuerpo que ni siquiera es lo que dice ser tampoco', async () => {
  const { cookie } = await h.admin(), json = 'application/json', part = 'multipart/form-data', bad: string[] = [];
  for (const [type, payload] of [[json, '{'], [json, 'null'], [json, '"x"'], [json, '{"__proto__":{"a":1}}'], [json, '{"constructor":{"prototype":{"a":1}}}'], [json, '['.repeat(50_000)], [json, ' '.repeat(2 * 1024 * 1024)], ['text/plain', 'x'], ['application/xml', '<a/>'], [part, 'x'], [`${part}; boundary=a`, '--a\r\n'], [`${part}; boundary=a`, '--a\r\nContent-Disposition: form-data; name="f"; filename="a\0.csv"\r\n\r\nsku;nombre\r\n--a--\r\n'], [`${part}; boundary=a`, ''], ['', 'x']] as const) {
    for (const { method, path } of h.routes().filter((r) => !['GET', 'DELETE'].includes(r.method) && !['/auth/logout', '/support/logout', '/admin/assistant/talk/restart'].includes(r.path))) {
      const res = await h.app.inject({ method, url: path.replace(/:\w+/g, randomUUID()), payload, remoteAddress: ip(), headers: { cookie, 'x-bot-key': KEY, ...(type ? { 'content-type': type } : {}) } });
      // Un archivo con el nombre dañado se lee igual, y la vista previa dice qué le falta
      if (res.statusCode >= 500 || (res.statusCode < 400 && JSON.parse(res.payload).status !== 'INVALID')) bad.push(`${res.statusCode} ${method} ${path} ${type} ${payload.slice(0, 40)}`);
    }
  }
  expect(bad).toEqual([]);
});
