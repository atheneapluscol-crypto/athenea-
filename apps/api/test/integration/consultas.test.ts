import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startApp, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => { h = await startApp(); });
afterAll(() => h.app.close());
beforeEach(() => h.reset());

describe('pedidos', () => {
  it('usa los precios de la base, no los del navegador', async () => {
    const { product } = await h.catalog();
    const res = await h.call('POST', '/orders', { body: { idempotencyKey: randomUUID(), total: 1, items: [{ variantId: product.variants[0].id, quantity: 3, unitPrice: 1 }] } });
    expect([res.status, res.body.total]).toEqual([201, 24000]);
    expect(res.body.message).toContain('Total: $ 24.000');
  });
  it('un doble clic (10 envíos a la vez) crea un solo pedido', async () => {
    const { product } = await h.catalog();
    const body = { idempotencyKey: randomUUID(), items: [{ variantId: product.variants[0].id, quantity: 1 }] };
    const all = await Promise.all(Array.from({ length: 10 }, () => h.call('POST', '/orders', { body })));
    expect(new Set(all.map((r) => r.status))).toEqual(new Set([201]));
    expect(new Set(all.map((r) => r.body.code)).size).toBe(1);
    expect(await h.db.order.count()).toBe(1);
  });
  it('rechaza agotados y conserva el histórico si el producto se borra', async () => {
    const { product, admin, category } = await h.catalog();
    const [a, b] = product.variants;
    const order = (variantId: string) => h.call('POST', '/orders', { body: { idempotencyKey: randomUUID(), items: [{ variantId, quantity: 1 }] } });
    await order(a.id);
    await h.call('PUT', `/admin/catalog/products/${product.id}`, { cookie: admin.cookie, body: { name: 'N', categoryId: category.id, variants: [{ ...a, id: undefined }, { label: b.label, price: b.price, available: false }] } });
    expect((await order(b.id)).body).toMatchObject({ statusCode: 409, unavailable: [b.id] });
    expect((await h.call('DELETE', `/admin/catalog/products/${product.id}`, { cookie: admin.cookie })).status).toBe(204);
    expect((await h.call('GET', '/admin/orders', { cookie: admin.cookie })).body.items[0].items[0]).toMatchObject({ productName: 'NETFLIX PANTALLA', unitPrice: 8000 });
  });
  it('consulta sin nombre ni cuenta, y al dueño le queda el registro', async () => {
    const { product, admin } = await h.catalog();
    const res = await h.call('POST', '/orders', { body: { idempotencyKey: randomUUID(), items: [{ variantId: product.variants[0].id, quantity: 1 }] } });
    expect(res.status).toBe(201);
    expect(res.body.message).toMatch(/^Hola ATHENEA\+\. Me interesa/);
    // Otra de hace 10 días: cuenta en el mes, no en la semana
    const old = await h.call('POST', '/orders', { body: { idempotencyKey: randomUUID(), items: [{ variantId: product.variants[0].id, quantity: 1 }] } });
    await h.db.order.update({ where: { code: old.body.code }, data: { createdAt: new Date(Date.now() - 10 * 86_400_000) } });
    const list = async (query = '') => (await h.call('GET', `/admin/orders${query}`, admin)).body;
    const today = await list('?period=TODAY');
    expect(today).toMatchObject({ total: 1, counts: { TODAY: 1, WEEK: 1, MONTH: 2, ALL: 2 } });
    expect(today.items.map((o: { code: string }) => o.code)).toEqual([res.body.code]);
    expect(await list()).toMatchObject({ total: 2 });
    const top = async (query = '') => (await h.call('GET', `/admin/orders/top${query}`, admin)).body;
    expect([await top('?period=WEEK'), await top()]).toEqual([[{ name: 'NETFLIX PANTALLA', count: 1 }], [{ name: 'NETFLIX PANTALLA', count: 2 }]]);
    const found = async (q: string) => (await h.call('GET', `/admin/orders?q=${q}`, admin)).body.total;
    expect([await found(res.body.code.toLowerCase()), await found('netflix'), await found('nada')]).toEqual([1, 2, 0]);
    expect((await h.call('GET', '/admin/dashboard', admin)).body.orders).toEqual({ TODAY: 1, WEEK: 1, MONTH: 2, ALL: 2 });
  });
  it('el gráfico cuenta por día, compara con el periodo anterior y dice qué línea mueve', async () => {
    const { product, admin } = await h.catalog();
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
