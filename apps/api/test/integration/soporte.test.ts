import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { CODE, startApp, type Harness } from './harness.js';

let h: Harness;
let adminCookie: string;
let mediaDir: string;

const DOC_A = '1090123456';
const DOC_B = '1090654321';
const DOC_NEW = '1090999888';
const A = { document: DOC_A, phone: '300 111 2233' }, B = { document: DOC_B, phone: '3009998877' }, GUEST = { document: DOC_NEW, phone: '3005550000' };
const TINY_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const TINY_OGG = Buffer.from('OggS\x00\x02\x00\x00\x00\x00\x00\x00\x00\x00', 'binary');

beforeAll(async () => {
  mediaDir = mkdtempSync(join(tmpdir(), 'athenea-support-media-'));
  process.env.MEDIA_DIR = mediaDir;
  process.env.WHATSAPP_CHANNEL_URL = 'https://whatsapp.com/channel/test-athenea';
  h = await startApp();
});
afterAll(async () => {
  delete process.env.MEDIA_DIR;
  delete process.env.WHATSAPP_CHANNEL_URL;
  await h.app.close();
  rmSync(mediaDir, { recursive: true, force: true });
});
beforeEach(async () => {
  await h.reset();
  await h.admin();
  adminCookie = h.cookieOf((await h.call('POST', '/auth/login', { body: { code: CODE } })).headers);
  await h.db.applicant.create({
    data: { name: 'Andrés Martínez', phone: '573001112233', document: DOC_A, trained: true, policy: '2026-12', status: 'NEW' },
  });
  await h.db.applicant.create({
    data: { name: 'Camila Pérez', phone: '573009998877', document: DOC_B, trained: false, policy: '2026-12', status: 'NEW' },
  });
});

it('no entrega historial ni pedidos a un documento no registrado', async () => {
  const res = await h.call('POST', '/support/session', { body: GUEST });
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ registered: false, joinUrl: '/unirme' });
  expect(res.headers['set-cookie']).toBeUndefined();
});

it('permite ayuda de registro aislada por sesión sin exponer datos previos de otro', async () => {
  const first = await h.call('POST', '/support/session', { body: { ...GUEST, helpWithoutRegistration: true } });
  expect(first.status).toBe(200);
  const cookie1 = h.cookieOf(first.headers);
  await h.call('POST', '/support/messages', { cookie: cookie1, body: { text: 'Mensaje secreto de intento 1' } });

  const second = await h.call('POST', '/support/session', { body: { ...GUEST, helpWithoutRegistration: true } });
  const cookie2 = h.cookieOf(second.headers);
  const me2 = await h.call('GET', '/support/me', { cookie: cookie2 });
  expect(JSON.stringify(me2.body.messages)).not.toContain('Mensaje secreto de intento 1');
});

it('flujo completo: cédula, vinculación de pedido, auto-respuesta, respuesta admin y estado en tiempo real', async () => {
  const { product } = await h.catalog();
  const variantId = product.variants[0]!.id;
  const idempotencyKey = randomUUID();

  // Usuario crea pedido desde la ficha del producto
  const created = await h.call('POST', '/orders', { body: { idempotencyKey, items: [{ variantId, quantity: 2 }] } });
  expect(created.status).toBe(201);
  const code = created.body.code as string;

  // Usuario se identifica con su cédula de capacitación
  const enter = await h.call('POST', '/support/session', { body: A });
  expect(enter.status).toBe(200);
  expect(enter.body.registered).toBe(true);
  expect(enter.body.firstName).toBe('Andrés');
  const userCookie = h.cookieOf(enter.headers);

  // Vincula el pedido usando su idempotencyKey
  const claimed = await h.call('POST', '/support/orders/claim', { cookie: userCookie, body: { idempotencyKey } });
  expect(claimed.status).toBe(200);
  expect(claimed.body.orders[0]).toMatchObject({ code, status: 'PENDING' });

  // Otro usuario no puede robar el mismo pedido
  const enterB = await h.call('POST', '/support/session', { body: B });
  const cookieB = h.cookieOf(enterB.headers);
  const steal = await h.call('POST', '/support/orders/claim', { cookie: cookieB, body: { idempotencyKey } });
  expect(steal.status).toBe(409);

  // Usuario escribe -> recibe solo el aviso de que llegó
  const faq = await h.call('POST', '/support/messages', { cookie: userCookie, body: { text: 'Comisiones y pagos' } });
  expect(faq.status).toBe(200);
  expect(faq.body.messages.at(-1).text).toContain('Recibimos tu mensaje');

  // Un segundo mensaje seguido no repite el aviso
  const secondMsg = await h.call('POST', '/support/messages', { cookie: userCookie, body: { text: 'Quedo atento' } });
  expect(secondMsg.status).toBe(200);
  expect(secondMsg.body.messages).toHaveLength(1);

  // Admin ve la conversación en pendientes buscando por cédula o código
  const list = await h.call('GET', `/admin/support?bucket=pending&q=${code}`, { cookie: adminCookie });
  expect(list.status).toBe(200);
  expect(list.body.items).toHaveLength(1);
  const threadId = list.body.items[0].id as string;

  // El resumen cuenta a quien escribió; quien solo entró no espera nada
  const dash = await h.call('GET', '/admin/dashboard', { cookie: adminCookie });
  expect(dash.body.support).toEqual({ pending: 1, unread: 1 });

  // Admin abre el hilo y actualiza el estado del pedido con nota
  const detail = await h.call('GET', `/admin/support/${threadId}`, { cookie: adminCookie });
  const orderId = detail.body.orders[0].id as string;
  const upd = await h.call('PATCH', `/admin/support/orders/${orderId}/status`, {
    cookie: adminCookie,
    body: { status: 'COMPLETED', note: 'Cuenta activada y entregada' },
  });
  expect(upd.status).toBe(200);
  expect(upd.body).toMatchObject({ status: 'COMPLETED', statusNote: 'Cuenta activada y entregada' });

  // Admin responde en el chat
  const replied = await h.call('POST', `/admin/support/${threadId}/reply`, {
    cookie: adminCookie,
    body: { text: 'Listo Andrés, ya quedó tu pedido completado.' },
  });
  expect(replied.status).toBe(200);
  const buckets = async () => (await h.call('GET', '/admin/support?bucket=all', { cookie: adminCookie })).body.counts;
  expect(await buckets()).toEqual({ pending: 0, active: 1, resolved: 0, all: 1 });

  // Usuario sincroniza por cursor y recibe la notificación del pedido y la respuesta del admin
  const sync = await h.call('GET', `/support/sync?v=${secondMsg.body.version}&after=${secondMsg.body.messages.at(-1).id}`, { cookie: userCookie });
  expect(sync.status).toBe(200);
  expect(sync.body.changed).toBe(true);
  expect(sync.body.orders[0]).toMatchObject({ code, status: 'COMPLETED', statusNote: 'Cuenta activada y entregada' });
  expect(sync.body.messages.some((m: { sender: string; text: string }) => m.sender === 'SYSTEM' && m.text.includes('Entregado'))).toBe(true);
  expect(sync.body.messages.some((m: { sender: string; text: string }) => m.sender === 'ADMIN' && m.text.includes('Listo Andrés'))).toBe(true);

  // Segundo poll con la misma versión devuelve changed: false sin cambios
  const same = await h.call('GET', `/support/sync?v=${sync.body.version}&after=${sync.body.messages.at(-1).id}`, { cookie: userCookie });
  expect(same.body).toEqual({ changed: false, version: sync.body.version });

  // Si vuelve a escribir, otra vez espera respuesta, aunque ya la hubieran atendido. Y una conversación resuelta se reabre sola
  await h.call('POST', '/support/messages', { cookie: userCookie, body: { text: 'Otra pregunta' } });
  expect(await buckets()).toMatchObject({ pending: 1, active: 0 });
  await h.call('PATCH', `/admin/support/${threadId}/status`, { cookie: adminCookie, body: { status: 'RESOLVED' } });
  expect(await buckets()).toMatchObject({ pending: 0, resolved: 1 });
  await h.call('POST', '/support/messages', { cookie: userCookie, body: { text: 'Falta algo' } });
  expect(await buckets()).toMatchObject({ pending: 1, resolved: 0 });
  expect((await h.call('GET', '/admin/dashboard', { cookie: adminCookie })).body.support.pending).toBe(1);
});

it('permite imágenes y audios privados con magic bytes y canal de difusión solo a registrados', async () => {
  const enterA = await h.call('POST', '/support/session', { body: A });
  const cookieA = h.cookieOf(enterA.headers);
  expect(enterA.body.broadcastUrl).toBe('https://whatsapp.com/channel/test-athenea');

  const enterB = await h.call('POST', '/support/session', { body: B });
  const cookieB = h.cookieOf(enterB.headers);

  const enterUnreg = await h.call('POST', '/support/session', { body: { ...GUEST, helpWithoutRegistration: true } });
  expect(enterUnreg.body.broadcastUrl).toBeNull();

  const imgRes = await h.upload('/support/messages/upload', cookieA, 'comprobante.png', TINY_PNG, 'image/png');
  expect(imgRes.status).toBe(200);
  const imgAtt = imgRes.body.messages[0].meta.attachments[0];
  expect(imgAtt.kind).toBe('image');
  const apiPath = (imgAtt.url as string).replace(/^\/api/, '');

  const audioRes = await h.upload('/support/messages/upload', cookieA, 'nota.ogg', TINY_OGG, 'audio/ogg');
  expect(audioRes.status).toBe(200);
  expect(audioRes.body.messages[0].meta.attachments[0].kind).toBe('audio');

  const fakeImg = await h.upload('/support/messages/upload', cookieA, 'malo.jpg', Buffer.from('not-an-image'), 'image/jpeg');
  expect(fakeImg.status).toBe(400);

  const noAuth = await h.app.inject({ method: 'GET', url: apiPath });
  expect(noAuth.statusCode).toBe(401);

  const otherUser = await h.app.inject({ method: 'GET', url: apiPath, headers: { cookie: cookieB } });
  expect(otherUser.statusCode).toBe(403);

  const owner = await h.app.inject({ method: 'GET', url: apiPath, headers: { cookie: cookieA } });
  expect(owner.statusCode).toBe(200);
  expect(owner.headers['x-content-type-options']).toBe('nosniff');

  const adminGet = await h.app.inject({ method: 'GET', url: apiPath, headers: { cookie: adminCookie } });
  expect(adminGet.statusCode).toBe(200);

  const storedFile = apiPath.split('/').pop()!;
  const publicBypass = await h.app.inject({ method: 'GET', url: `/media/.support-private/${storedFile}` });
  expect(publicBypass.statusCode).toBe(404);
});

it('detecta entrega de licencia en el chat y activa el pedido sin copiar credenciales a la nota', async () => {
  const { product } = await h.catalog();
  const idempotencyKey = randomUUID();
  await h.call('POST', '/orders', { body: { idempotencyKey, items: [{ variantId: product.variants[0]!.id, quantity: 1 }] } });

  const enter = await h.call('POST', '/support/session', { body: A });
  const cookieA = h.cookieOf(enter.headers);
  await h.call('POST', '/support/orders/claim', { cookie: cookieA, body: { idempotencyKey } });

  const list = await h.call('GET', '/admin/support?bucket=pending', { cookie: adminCookie });
  const threadId = list.body.items[0].id as string;

  await h.call('POST', `/admin/support/${threadId}/reply`, {
    cookie: adminCookie,
    body: { text: 'Licencia activada.\nUsuario: demo@ejemplo.com\nClave: secreta-123' },
  });

  const me = await h.call('GET', '/support/me', { cookie: cookieA });
  expect(me.body.orders[0]).toMatchObject({ status: 'COMPLETED', statusNote: 'Entregado en el chat' });
  expect(me.body.orders[0].items[0]).toMatchObject({ productSlug: product.slug, categoryName: expect.any(String) });
  expect(me.body.orders[0].statusNote).not.toContain('secreta-123');
});

it('la cédula sola no abre nada: hace falta el número con el que se registró', async () => {
  const mine = h.cookieOf((await h.call('POST', '/support/session', { body: A })).headers);
  await h.call('POST', '/support/messages', { cookie: mine, body: { text: 'Mi clave es secreta-123' } });

  expect((await h.call('POST', '/support/session', { body: { document: DOC_A } })).status).toBe(400);
  const wrong = await h.call('POST', '/support/session', { body: { document: DOC_A, phone: '3001112234' } });
  const unknown = await h.call('POST', '/support/session', { body: GUEST });
  // Lo mismo si la cédula existe que si no
  expect(wrong.body).toEqual(unknown.body);
  expect(wrong.headers['set-cookie']).toBeUndefined();

  // Registrarse con la cédula de otra persona y un número propio tampoco
  await h.db.applicant.create({ data: { name: 'Otra Persona', phone: '573110000000', document: DOC_A, trained: false, policy: '2026-12' } });
  expect((await h.call('POST', '/support/session', { body: { document: DOC_A, phone: '3110000000' } })).body.registered).toBe(false);
  // Ni aunque el registro de siempre se haya borrado
  await h.db.applicant.deleteMany({ where: { document: DOC_A, phone: '573001112233' } });
  expect((await h.call('POST', '/support/session', { body: { document: DOC_A, phone: '3110000000' } })).body.registered).toBe(false);
});

it('probar números con una cédula se frena, también desde otra dirección, y solo para esa cédula', async () => {
  for (let i = 0; i < 6; i++) expect((await h.call('POST', '/support/session', { ip: `10.0.0.${i}`, body: { document: DOC_A, phone: `300000000${i}` } })).status).toBe(200);
  expect((await h.call('POST', '/support/session', { ip: '10.0.1.1', body: A })).status).toBe(429);
  expect((await h.call('POST', '/support/session', { ip: '10.0.1.1', body: B })).body.registered).toBe(true);
  expect(await h.redis.ttl(`support:try:${DOC_A}`)).toBeGreaterThan(0);
});

it('pedir ayuda sin registro con la cédula de alguien va aparte y no muestra lo de esa persona', async () => {
  const mine = h.cookieOf((await h.call('POST', '/support/session', { body: A })).headers);
  await h.call('POST', '/support/messages', { cookie: mine, body: { text: 'Lo mío' } });
  const guest = await h.call('POST', '/support/session', { body: { document: DOC_A, phone: '3110000000', helpWithoutRegistration: true } });
  expect(guest.body).toMatchObject({ registered: false, firstName: null, messages: [], orders: [] });
  await h.call('POST', '/support/messages', { cookie: h.cookieOf(guest.headers), body: { text: 'Cambié de número' } });

  const { items } = (await h.call('GET', '/admin/support', { cookie: adminCookie })).body;
  expect(items.map((t: { registered: boolean; displayName: string }) => [t.registered, t.displayName])).toEqual([[false, 'Sin registro'], [true, 'Andrés Martínez']]);
  const detail = await h.call('GET', `/admin/support/${items[0].id}`, { cookie: adminCookie });
  expect(detail.body).toMatchObject({ applicant: null, orders: [], thread: { phone: '573110000000' } });

  // La respuesta le llega a quien preguntó, no a la otra persona
  await h.call('POST', `/admin/support/${items[0].id}/reply`, { cookie: adminCookie, body: { text: 'Te ayudo' } });
  expect((await h.call('GET', '/support/unread', { cookie: h.cookieOf(guest.headers) })).body).toEqual({ unread: 1 });
  expect((await h.call('GET', '/support/unread', { cookie: mine })).body).toEqual({ unread: 0 });
  expect(JSON.stringify((await h.call('GET', '/support/me', { cookie: mine })).body)).not.toContain('Te ayudo');
});

it('lo que preguntó antes de registrarse lo sigue viendo al entrar, con sus fotos', async () => {
  const guest = h.cookieOf((await h.call('POST', '/support/session', { body: { ...GUEST, helpWithoutRegistration: true } })).headers);
  const sent = await h.upload('/support/messages/upload', guest, 'foto.png', TINY_PNG, 'image/png', {}, { text: '¿Cómo me registro?' });
  // Una foto también espera respuesta y recibe el aviso
  expect(sent.body).toMatchObject({ status: 'WAITING' });
  expect(sent.body.messages).toHaveLength(2);
  const file = sent.body.messages[0].meta.attachments[0].url.replace(/^\/api/, '');

  await h.db.applicant.create({ data: { name: 'Nueva Persona', phone: '573005550000', document: DOC_NEW, trained: false, policy: '2026-12' } });
  const entered = await h.call('POST', '/support/session', { cookie: guest, body: GUEST });
  expect(entered.body).toMatchObject({ registered: true, status: 'WAITING' });
  expect(entered.body.messages[0].text).toBe('¿Cómo me registro?');
  expect((await h.call('GET', file, { cookie: h.cookieOf(entered.headers) })).status).toBe(200);
  expect((await h.call('GET', file, { cookie: guest })).status).toBe(401);
  // En el panel queda una sola conversación, no una vacía
  expect((await h.call('GET', '/admin/support', { cookie: adminCookie })).body.items).toMatchObject([{ displayName: 'Nueva Persona', unreadAdmin: 1 }]);
  expect(await h.db.supportThread.count()).toBe(1);
});

it('al entregar un pedido nacen sus licencias; la persona ve solo las activas y el equipo les cambia el estado', async () => {
  const { product } = await h.catalog();
  const variant = product.variants[0]!;
  await h.db.variant.update({ where: { id: variant.id }, data: { label: '30 DIAS' } });
  const enter = await h.call('POST', '/support/session', { body: A }), cookie = h.cookieOf(enter.headers);
  expect(enter.body.licenses).toEqual([]);
  const key = randomUUID(), { code } = (await h.call('POST', '/orders', { body: { idempotencyKey: key, items: [{ variantId: variant.id, quantity: 2 }] } })).body;
  await h.call('POST', '/support/orders/claim', { cookie, body: { idempotencyKey: key } });
  const order = await h.db.order.findUniqueOrThrow({ where: { code } }), thread = await h.db.supportThread.findFirstOrThrow({ where: { document: DOC_A } });
  const status = (value: string) => h.call('PATCH', `/admin/support/orders/${order.id}/status`, { cookie: adminCookie, body: { status: value } });
  const mine = async () => (await h.call('GET', '/support/me', { cookie })).body.licenses as { id: string; name: string; plan: string; expiresOn: string | null }[];
  const change = (id: string, body: object, as = adminCookie) => h.call('PATCH', `/admin/support/licenses/${id}`, { cookie: as, body });
  const day = (by: number) => new Date(Date.now() - 5 * 3_600_000 + by * 86_400_000).toISOString().slice(0, 10);

  // Entregarlo dos veces no las repite
  await status('COMPLETED'); await status('COMPLETED');
  const two = await mine();
  expect(two).toHaveLength(2);
  expect(two[0]).toMatchObject({ name: product.name, plan: '30 DIAS', expiresOn: day(30) });

  // Suspenderla la quita de la vista de la persona, le avisa, y no la da por atendida si esperaba respuesta
  await h.call('POST', '/support/messages', { cookie, body: { text: 'Hola' } });
  const before = (await h.call('GET', '/support/sync', { cookie })).body.version;
  expect((await change(two[0]!.id, { status: 'SUSPENDED', expiresOn: day(30) })).body).toMatchObject({ status: 'SUSPENDED' });
  const sync = (await h.call('GET', `/support/sync?v=${before}`, { cookie })).body;
  expect(sync).toMatchObject({ changed: true, licenses: [{ id: two[1]!.id }] });
  expect(sync.messages.at(-1).text).toBe(`Tu licencia ${product.name} (30 DIAS) está suspendida.`);
  expect((await h.db.supportThread.findUniqueOrThrow({ where: { id: thread.id } })).lastSender).toBe('USER');

  // Una fecha que ya pasó no se puede dejar activa; la que se vence sola se lee vencida
  expect((await change(two[0]!.id, { status: 'ACTIVE', expiresOn: day(-1) })).status).toBe(400);
  await h.db.license.update({ where: { id: two[1]!.id }, data: { expiresOn: new Date(day(-1)) } });
  expect(await mine()).toEqual([]);
  const seen = (await h.call('GET', `/admin/support/${thread.id}`, { cookie: adminCookie })).body.licenses as { id: string; status: string }[];
  expect(new Map(seen.map((l) => [l.id, l.status]))).toEqual(new Map([[two[0]!.id, 'SUSPENDED'], [two[1]!.id, 'EXPIRED']]));
  await change(two[1]!.id, { status: 'ACTIVE', expiresOn: day(0) });
  expect(await mine()).toMatchObject([{ id: two[1]!.id, expiresOn: day(0) }]);

  // Cancelar el pedido las apaga, y entregarlo otra vez las devuelve
  await status('CANCELLED');
  expect(await mine()).toEqual([]);
  await status('COMPLETED');
  expect(await mine()).toHaveLength(2);

  // Una agregada a mano, sin fecha. La de otra persona no se ve
  const added = await h.call('POST', `/admin/support/${thread.id}/licenses`, { cookie: adminCookie, body: { name: 'Netflix', plan: 'Perfil 2', expiresOn: null } });
  expect(added.status).toBe(201);
  expect(await mine()).toHaveLength(3);
  const other = h.cookieOf((await h.call('POST', '/support/session', { body: B })).headers);
  expect((await h.call('GET', '/support/me', { cookie: other })).body.licenses).toEqual([]);
  const guest = h.cookieOf((await h.call('POST', '/support/session', { body: { ...A, phone: '3005550000', helpWithoutRegistration: true } })).headers);
  expect((await h.call('GET', '/support/me', { cookie: guest })).body.licenses).toEqual([]);
  // Con la sesión del chat no se cambia nada
  expect((await change(added.body.id, { status: 'ACTIVE', expiresOn: null }, cookie)).status).toBe(401);
});
