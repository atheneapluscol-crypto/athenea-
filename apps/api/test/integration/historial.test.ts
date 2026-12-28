import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { HistoryItem } from '@athenea/contracts';
import { startApp, type Harness, type Method } from './harness.js';

let h: Harness, owner: string;
beforeAll(async () => { h = await startApp(); });
afterAll(() => h.app.close());
beforeEach(async () => { await h.reset(); await h.db.auditLog.deleteMany(); });

const page = async (query = '') => (await h.call('GET', `/admin/history${query}`, { cookie: owner })).body as { items: HistoryItem[]; next: string | null };
const last = async () => (await page()).items[0]!;
const send = (method: Method, url: string, body?: unknown, cookie = owner) => h.call(method, url, { cookie, body });
/** El catálogo de prueba, con lo que pide un guardado completo. */
async function start() {
  const { product, admin } = await h.catalog(); owner = admin.cookie; await h.db.auditLog.deleteMany();
  const { name, categoryId, description, status, sku, position, imageUrls, optionName, formUrl } = product, variants = product.variants.map(({ label, price, available }: { label: string; price: number; available: boolean }) => ({ label, price, available }));
  return { id: product.id as string, url: `/admin/catalog/products/${product.id}`, body: { name, categoryId, description: description ?? '', status, sku, position, imageUrls, optionName: optionName ?? '', formUrl, variants } };
}
const invite = async (name: string) => { const { code, person } = (await send('POST', '/admin/people', { name })).body; return { id: person.id as string, cookie: h.cookieOf((await h.call('POST', '/auth/login', { body: { code } })).headers) }; };

describe('qué cambió cada persona', () => {
  it('un precio: queda quién fue, en qué producto, y el antes y el después', async () => {
    const { id, url, body } = await start(), ana = await invite('Ana'), [first, ...rest] = body.variants;
    expect((await send('PUT', url, { ...body, variants: [{ ...first, price: 98_700 }, ...rest] }, ana.cookie)).status).toBe(200);
    const item = await last();
    expect(item).toMatchObject({ person: { id: ana.id, name: 'Ana' }, action: 'edited', kind: 'product', subjectId: id, subject: body.name });
    expect(item.changes).toEqual([{ field: 'Precio', of: first.label, from: expect.stringMatching(/^(\$ [\d.]+|Consultar)$/), to: '$ 98.700' }]);
  });
  it('varias cosas a la vez, opciones que llegan y se van, y una foto por otra', async () => {
    const { url, body } = await start(), [first] = body.variants;
    await send('PUT', url, { ...body, imageUrls: ['https://a.co/1.jpg'] });
    await send('PUT', url, { ...body, name: 'OTRO NOMBRE', imageUrls: ['https://a.co/2.jpg'], variants: [{ label: 'NUEVA', price: null, available: false }] });
    const { changes } = await last();
    expect(changes).toContainEqual({ field: 'Nombre', from: body.name, to: 'OTRO NOMBRE' });
    expect(changes).toContainEqual({ field: 'Precio', of: 'NUEVA', from: '', to: 'Consultar, agotado' });
    expect(changes).toContainEqual({ field: 'Precio', of: first.label, from: expect.any(String), to: '' });
    expect(changes).toContainEqual({ field: 'Fotos', from: '', to: 'Cambió' });
  });
  it('de una descripción larga se guarda el pedazo que cambió', async () => {
    const { url, body } = await start(), text = 'palabra '.repeat(200);
    await send('PUT', url, { ...body, description: `${text}ANTES fin` }); await send('PUT', url, { ...body, description: `${text}DESPUÉS fin` });
    const [change] = (await last()).changes;
    expect(change).toMatchObject({ field: 'Descripción', from: expect.stringContaining('ANTES'), to: expect.stringContaining('DESPUÉS') });
    expect(change!.to.length).toBeLessThan(170);
  });
  it('lo que no cambió nada, o no se pudo guardar, no aparece', async () => {
    const { url, body } = await start();
    await send('PUT', url, body);
    expect((await send('PUT', url, { ...body, name: '' })).status).toBe(400);
    expect((await send('PUT', url, { ...body, name: 'TARDE', seen: '2020-01-01T00:00:00.000Z' })).status).toBe(409);
    expect((await page()).items).toEqual([]);
  });
  it('revisar, cambiar varios, crear y borrar se dicen por su nombre; al borrar queda lo que tenía', async () => {
    const { id, url, body } = await start();
    await send('PUT', `${url}/review`, { reviewed: true }); expect(await last()).toMatchObject({ action: 'reviewed', subject: body.name, changes: [] });
    await send('PUT', `${url}/review`, { reviewed: false }); expect((await last()).action).toBe('unreviewed');
    await send('PATCH', '/admin/catalog/products', { ids: [id], status: 'ARCHIVED', priceChangePercent: -10 });
    expect(await last()).toMatchObject({ action: 'edited', kind: 'products', subject: '1', changes: [{ field: 'Estado', to: 'Archivado' }, { field: 'Precios', to: 'Bajaron 10 %' }] });
    const made = (await send('POST', '/admin/catalog/products', { ...body, name: 'NUEVO', sku: undefined })).body.id;
    expect(await last()).toMatchObject({ action: 'created', kind: 'product', subjectId: made, subject: 'NUEVO' });
    await send('DELETE', `/admin/catalog/products/${made}`);
    const gone = await last();
    expect(gone).toMatchObject({ action: 'deleted', subject: 'NUEVO' }); expect(gone.changes).toContainEqual({ field: 'Nombre', from: 'NUEVO', to: '' });
  });
  it('también lo demás del panel', async () => {
    const { body: { categoryId } } = await start(), course = (await send('POST', '/admin/training/courses', { title: 'CURSO', published: false })).body;
    const steps: [Method, string, unknown, object][] = [
      ['PUT', `/admin/training/courses/${course.id}`, { title: 'CURSO', published: true }, { action: 'edited', kind: 'course', changes: [{ field: 'Publicada', from: 'No', to: 'Sí' }] }],
      ['POST', `/admin/training/courses/${course.id}/lessons`, { title: 'GUÍA' }, { action: 'created', kind: 'lesson', subject: 'GUÍA' }],
      ['PUT', '/admin/training/courses/order', { ids: [course.id] }, { action: 'ordered', kind: 'course' }],
      ['POST', '/admin/training/live', { title: 'EN VIVO', startsAt: '2030-01-01T15:00:00Z', minutes: 60, weeks: 2 }, { action: 'created', kind: 'live', subject: 'EN VIVO' }],
      ['POST', '/admin/tasks', { title: 'LLAMAR', day: '2030-01-01' }, { action: 'created', kind: 'task', subject: 'LLAMAR' }],
      ['POST', '/admin/people', { name: 'Luis' }, { action: 'created', kind: 'person', subject: 'Luis' }],
      ['POST', '/admin/catalog/categories', { name: 'HIJA', parentId: categoryId }, { action: 'created', kind: 'category', subject: 'HIJA' }],
    ];
    for (const [method, url, sent, told] of steps) { const { status } = await send(method, url, sent); expect(status, `${method} ${url}`).toBeLessThan(300); expect(await last(), url).toMatchObject(told); }
  });
  it('de quien dejó sus datos se ve el nombre mientras exista; si se borra, no queda en el historial', async () => {
    await start();
    await h.call('POST', '/referrals', { body: { referrerName: 'Ana', referrerPhone: '3001112233', name: 'Persona Privada', phone: '3102223344', consent: true } });
    const { id } = await h.db.referral.findFirstOrThrow();
    await send('PATCH', `/admin/referrals/${id}`, { status: 'JOINED' });
    expect(await last()).toMatchObject({ kind: 'referral', subject: 'Persona Privada', changes: [{ field: 'Estado', from: 'Nuevo', to: 'Ya vende' }] });
    await send('DELETE', `/admin/referrals/${id}`);
    expect(await last()).toMatchObject({ action: 'deleted', kind: 'referral', subject: '' });
    expect(JSON.stringify([await page(), await h.db.auditLog.findMany()])).not.toContain('Persona Privada');
  });
  it('se pide por persona y por partes, sin repetir ni saltarse nada, y lo de quien se fue se conserva', async () => {
    const { url, body } = await start(), ana = await invite('Ana');
    for (let i = 0; i < 33; i++) await send('PUT', url, { ...body, name: `N${i}` }, ana.cookie);
    await send('PUT', url, { ...body, name: 'DEL DUEÑO' });
    const one = await page(`?person=${ana.id}`), two = await page(`?person=${ana.id}&before=${one.next}`);
    expect([one.items.length, two.items.length, two.next]).toEqual([30, 3, null]);
    expect([...one.items, ...two.items].map((x) => x.subject)).toEqual(Array.from({ length: 33 }, (_, i) => `N${32 - i}`));
    await send('DELETE', `/admin/people/${ana.id}`);
    expect((await page()).items.slice(0, 3).map((x) => [x.person.name, x.action, x.subject])).toEqual([['Admin', 'deleted', 'Ana'], ['Admin', 'edited', 'DEL DUEÑO'], ['Ana', 'edited', 'N32']]);
  });
  it('solo lo ven el dueño y quien desarrolla', async () => {
    await start(); const ana = await invite('Ana');
    expect([(await h.call('GET', '/admin/history', { cookie: ana.cookie })).status, (await h.call('GET', '/admin/history')).status]).toEqual([403, 401]);
  });
});
