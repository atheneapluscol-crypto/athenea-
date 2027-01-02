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
  const res = await h.call('POST', '/support/session', { body: { document: DOC_NEW } });
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ registered: false, joinUrl: '/unirme' });
  expect(res.headers['set-cookie']).toBeUndefined();
});

it('permite ayuda de registro aislada por sesión sin exponer datos previos de otro', async () => {
  const first = await h.call('POST', '/support/session', { body: { document: DOC_NEW, helpWithoutRegistration: true } });
  expect(first.status).toBe(200);
  const cookie1 = h.cookieOf(first.headers);
  await h.call('POST', '/support/messages', { cookie: cookie1, body: { text: 'Mensaje secreto de intento 1' } });

  const second = await h.call('POST', '/support/session', { body: { document: DOC_NEW, helpWithoutRegistration: true } });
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
  const enter = await h.call('POST', '/support/session', { body: { document: DOC_A } });
  expect(enter.status).toBe(200);
  expect(enter.body.registered).toBe(true);
  expect(enter.body.firstName).toBe('Andrés');
  const userCookie = h.cookieOf(enter.headers);

  // Vincula el pedido usando su idempotencyKey
  const claimed = await h.call('POST', '/support/orders/claim', { cookie: userCookie, body: { idempotencyKey } });
  expect(claimed.status).toBe(200);
  expect(claimed.body.orders[0]).toMatchObject({ code, status: 'PENDING' });

  // Otro usuario no puede robar el mismo pedido
  const enterB = await h.call('POST', '/support/session', { body: { document: DOC_B } });
  const cookieB = h.cookieOf(enterB.headers);
  const steal = await h.call('POST', '/support/orders/claim', { cookie: cookieB, body: { idempotencyKey } });
  expect(steal.status).toBe(409);

  // Usuario escribe -> recibe únicamente la respuesta automática del horario de atención
  const faq = await h.call('POST', '/support/messages', { cookie: userCookie, body: { text: 'Comisiones y pagos' } });
  expect(faq.status).toBe(200);
  expect(faq.body.messages.at(-1).text).toContain('Horario de atención');

  // Un segundo mensaje seguido no repite el horario
  const secondMsg = await h.call('POST', '/support/messages', { cookie: userCookie, body: { text: 'Quedo atento' } });
  expect(secondMsg.status).toBe(200);
  expect(secondMsg.body.messages).toHaveLength(1);

  // Admin ve la conversación en pendientes buscando por cédula o código
  const list = await h.call('GET', `/admin/support?bucket=pending&q=${code}`, { cookie: adminCookie });
  expect(list.status).toBe(200);
  expect(list.body.items).toHaveLength(1);
  const threadId = list.body.items[0].id as string;

  // Dashboard refleja los 2 hilos abiertos/en espera (DOC_A con mensajes sin leer, DOC_B recién abierto)
  const dash = await h.call('GET', '/admin/dashboard', { cookie: adminCookie });
  expect(dash.body.support).toEqual({ pending: 2, unread: 1 });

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

  // Usuario sincroniza por cursor y recibe la notificación del pedido y la respuesta del admin
  const sync = await h.call('GET', `/support/sync?v=${secondMsg.body.version}&after=${secondMsg.body.messages.at(-1).id}`, { cookie: userCookie });
  expect(sync.status).toBe(200);
  expect(sync.body.changed).toBe(true);
  expect(sync.body.orders[0]).toMatchObject({ code, status: 'COMPLETED', statusNote: 'Cuenta activada y entregada' });
  expect(sync.body.messages.some((m: { sender: string; text: string }) => m.sender === 'SYSTEM' && m.text.includes('Completado'))).toBe(true);
  expect(sync.body.messages.some((m: { sender: string; text: string }) => m.sender === 'ADMIN' && m.text.includes('Listo Andrés'))).toBe(true);

  // Segundo poll con la misma versión devuelve changed: false sin cambios
  const same = await h.call('GET', `/support/sync?v=${sync.body.version}&after=${sync.body.messages.at(-1).id}`, { cookie: userCookie });
  expect(same.body).toEqual({ changed: false, version: sync.body.version });
});

it('permite imágenes y audios privados con magic bytes y canal de difusión solo a registrados', async () => {
  const enterA = await h.call('POST', '/support/session', { body: { document: DOC_A } });
  const cookieA = h.cookieOf(enterA.headers);
  expect(enterA.body.broadcastUrl).toBe('https://whatsapp.com/channel/test-athenea');

  const enterB = await h.call('POST', '/support/session', { body: { document: DOC_B } });
  const cookieB = h.cookieOf(enterB.headers);

  const enterUnreg = await h.call('POST', '/support/session', { body: { document: DOC_NEW, helpWithoutRegistration: true } });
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

  const enter = await h.call('POST', '/support/session', { body: { document: DOC_A } });
  const cookieA = h.cookieOf(enter.headers);
  await h.call('POST', '/support/orders/claim', { cookie: cookieA, body: { idempotencyKey } });

  const list = await h.call('GET', '/admin/support?bucket=pending', { cookie: adminCookie });
  const threadId = list.body.items[0].id as string;

  await h.call('POST', `/admin/support/${threadId}/reply`, {
    cookie: adminCookie,
    body: { text: 'Licencia activada.\nUsuario: demo@ejemplo.com\nClave: secreta-123' },
  });

  const me = await h.call('GET', '/support/me', { cookie: cookieA });
  expect(me.body.orders[0]).toMatchObject({ status: 'COMPLETED', statusNote: 'Licencia entregada en el chat' });
  expect(me.body.orders[0].items[0]).toMatchObject({ productSlug: product.slug, categoryName: expect.any(String) });
  expect(me.body.orders[0].statusNote).not.toContain('secreta-123');
});
