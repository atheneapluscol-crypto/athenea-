import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { ImportsService } from '../../src/modules/imports/index.js';
import { startApp, type Harness } from './harness.js';

/** Todo a la vez: gente mirando y preguntando mientras el dueño edita, muda, ordena, borra y sube archivos. Al final, las cuentas tienen que cuadrar. */
let h: Harness;
beforeAll(async () => { h = await startApp(); await h.reset(); });
afterAll(() => h.app.close());

const MS = 5_000;
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!, n = (max: number) => Math.floor(Math.random() * max);

it('cuadra todo después de una tormenta', async () => {
  const { cookie } = await h.admin(), send = (method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, body?: unknown) => h.call(method, url, { cookie, body });
  const categories: string[] = [], products: string[] = [];
  for (let i = 0; i < 8; i++) categories.push((await send('POST', '/admin/catalog/categories', { name: `LINEA ${i}`, parentId: i > 3 ? categories[i - 4] : null })).body.id);
  const variants = (count = 1 + n(8)) => Array.from({ length: count }, (_, i) => ({ label: `${i + 1} MES`, price: n(6) ? 1000 * (1 + n(50)) : null, available: n(8) > 0 }));
  const product = () => ({ name: `PRODUCTO ${n(1e6)}`, categoryId: pick(categories), variants: variants() });
  for (let i = 0; i < 20; i++) products.push((await send('POST', '/admin/catalog/products', { ...product(), sku: `S-${i}` })).body.id);
  const lessons: string[] = [], course = (await send('POST', '/admin/training/courses', { title: 'CURSO', published: true })).body;
  for (let i = 0; i < 4; i++) lessons.push((await send('POST', `/admin/training/courses/${course.id}/lessons`, { title: `L${i}` })).body.id);

  const failures: string[] = [], statuses = new Map<string, number>(), until = Date.now() + MS, keys: string[] = [], codes = new Map<string, string>(), people = Array.from({ length: 30 }, () => randomUUID());
  /** Lo único que puede pasar además de salir bien: que algo ya no exista (404) o esté agotado, repetido o en uso (400, 409). */
  const loop = async (name: string, copies: number, step: () => Promise<{ status: number; body: unknown }>) => {
    await Promise.all(Array.from({ length: copies }, async () => {
      // En un equipo ocupado cinco segundos alcanzan para poco: sigue hasta tener qué cuadrar, sin eternizarse si algo falla
      while (Date.now() < until || (codes.size < 20 && !failures.length && Date.now() < until + 40_000)) {
        const { status, body } = await step(), key = `${name} ${status}`;
        statuses.set(key, (statuses.get(key) ?? 0) + 1);
        if (status >= 500 || status === 401 || status === 403) failures.push(`${key} ${JSON.stringify(body)}`);
      }
    }));
  };
  const seen = async () => { const items = (await h.call('GET', `/catalog/products?pageSize=48&sort=${pick(['default', 'price_asc', 'newest', 'name'])}`)).body.items as { slug: string }[]; return items.length ? h.call('GET', `/catalog/products/${pick(items).slug}`) : { status: 200, body: null }; };
  const imports = h.app.get(ImportsService);
  await Promise.all([
    loop('mirar', 6, seen),
    loop('buscar', 2, () => h.call('GET', `/catalog/products?q=producto+${n(100)}`)),
    loop('preguntar', 6, async () => {
      const { body } = await seen() as { body: { variants?: { id: string; available: boolean }[] } | null }, items = (body?.variants ?? []).filter((v) => v.available).slice(0, 1 + n(3)).map((v) => ({ variantId: v.id, quantity: 1 + n(5) }));
      if (!items.length) return { status: 200, body: null };
      const idempotencyKey = keys.length && !n(4) ? pick(keys) : randomUUID(); keys.push(idempotencyKey);
      // Y doble clic
      const [one, two] = await Promise.all([0, 1].map(() => h.call('POST', '/orders', { body: { idempotencyKey, items }, ip: `10.0.${n(250)}.${n(250)}` })));
      for (const { status, body } of [one!, two!]) if (status === 201) { if ((codes.get(idempotencyKey) ?? body.code) !== body.code) failures.push('un mismo envío dio dos pedidos'); codes.set(idempotencyKey, body.code); }
      return one!;
    }),
    loop('editar', 2, () => send('PUT', `/admin/catalog/products/${pick(products)}`, product())),
    loop('precios en lote', 1, () => send('PATCH', '/admin/catalog/products', { ids: products.toSorted(() => Math.random() - 0.5).slice(0, 12), priceChangePercent: pick([10, -10, 25]) })),
    loop('publicar en lote', 1, () => send('PATCH', '/admin/catalog/products', { ids: products.toSorted(() => Math.random() - 0.5).slice(0, 12), status: pick(['ACTIVE', 'ACTIVE', 'DRAFT'] as const), categoryId: pick(categories) })),
    loop('mudar categorías', 2, () => send('PUT', '/admin/catalog/categories/order', { parentId: n(2) ? pick(categories) : null, ids: categories.toSorted(() => Math.random() - 0.5).slice(0, 3) })),
    loop('editar categorías', 2, () => { const i = n(8); return send('PUT', `/admin/catalog/categories/${categories[i]}`, { name: `LINEA ${i}`, parentId: n(2) ? pick(categories) : null }); }),
    loop('subir archivo', 1, async () => {
      const rows = Array.from({ length: 20 }, () => { const s = n(20); return `S-${s};CARGA ${s};LINEA ${n(12)};${1 + n(3)} MES;${1000 * (1 + n(9))}`; }), names = new Map(rows.map((r) => [r.split(';').slice(0, 4).join(';').replace(/;LINEA \d+/, ''), r]));
      const bySku = new Map<string, string>(), tidy = [...names.values()].map((r) => { const c = r.split(';'); const line = bySku.get(c[0]!) ?? c[2]!; bySku.set(c[0]!, line); c[2] = line; return c.join(';'); });
      const job = (await h.upload('/admin/imports', cookie, 'a.csv', `sku;nombre;categoria;variante;precio\n${tidy.join('\n')}`)).body;
      if (job.status !== 'READY') return { status: 599, body: job };
      await h.db.importJob.update({ where: { id: job.id }, data: { status: 'QUEUED' } });
      return imports.apply(job.id).then(() => ({ status: 200, body: null }), (e: Error) => ({ status: 500, body: e.message }));
    }),
    loop('ver video', 2, () => h.call('POST', `/training/lessons/${pick(lessons)}/visit`, { body: { visitor: pick(people), done: n(2) > 0 }, ip: `10.1.${n(250)}.${n(250)}` })),
    loop('responder', 1, () => h.call('POST', `/training/courses/${course.id}/survey`, { body: { visitor: pick(people), answers: { sirvio: 1 + n(5) } }, ip: `10.2.${n(250)}.${n(250)}` })),
    loop('ordenar videos', 1, () => send('PUT', `/admin/training/courses/${course.id}/lessons/order`, { ids: lessons.toSorted(() => Math.random() - 0.5) })),
    loop('panel', 2, () => h.call('GET', pick(['/admin/dashboard', '/admin/orders', '/admin/orders/top', '/admin/orders/trend', '/admin/catalog/products', '/admin/catalog/categories', '/admin/training/stats', '/admin/imports']), { cookie })),
  ]);
  expect([...new Set(failures)], [...statuses].sort().map(([k, v]) => `${v}× ${k}`).join('\n')).toEqual([]);

  // Cada total es la suma de lo suyo, y cada envío es un solo pedido
  expect(await h.db.$queryRaw`SELECT o.code FROM orders o WHERE o.total <> (SELECT COALESCE(sum(COALESCE(unit_price, 0)::bigint * quantity), 0) FROM order_items i WHERE i.order_id = o.id)`).toEqual([]);
  expect(await h.db.order.count()).toBe(codes.size);
  expect(codes.size).toBeGreaterThan(10);
  // Los precios resumidos de cada producto son los de sus variantes, y nunca queda uno sin variantes
  expect(await h.db.$queryRaw`
    SELECT p.sku FROM products p LEFT JOIN variants v ON v.product_id = p.id GROUP BY p.id
    HAVING p.variant_count <> count(v.id) OR count(v.id) = 0 OR p.min_price IS DISTINCT FROM min(v.price) FILTER (WHERE v.available) OR p.max_price IS DISTINCT FROM max(v.price) FILTER (WHERE v.available)`).toEqual([]);
  // El árbol sigue siendo un árbol: desde arriba se llega a todas las categorías
  const [tree] = await h.db.$queryRaw<{ reached: number; total: number }[]>`
    WITH RECURSIVE t AS (SELECT id FROM categories WHERE parent_id IS NULL UNION SELECT c.id FROM categories c JOIN t ON c.parent_id = t.id) SELECT (SELECT count(*) FROM t)::int AS reached, (SELECT count(*) FROM categories)::int AS total`;
  expect(tree!.reached).toBe(tree!.total);
  expect((await h.db.lesson.findMany({ orderBy: { position: 'asc' } })).map((l) => l.position)).toEqual([0, 1, 2, 3]);
  // Y lo que ve la gente es lo que hay
  const shown = (await h.call('GET', '/catalog/products?pageSize=100')).body, cards = new Map(shown.items.map((i: { id: string; name: string }) => [i.id, i.name]));
  const real = await h.db.product.findMany({ where: { status: 'ACTIVE' }, select: { id: true, name: true } });
  expect(cards).toEqual(new Map(real.map((p) => [p.id, p.name])));
  expect(shown.total).toBe(real.length);
}, 90_000);

it('quien guarda ve lo suyo enseguida, aunque todos estén mirando', async () => {
  await h.reset();
  const { product, category, admin } = await h.catalog();
  let on = true, looks = 0;
  const statuses = new Set<number>(), crowd = Promise.all(Array.from({ length: 20 }, async () => { while (on) { statuses.add((await h.call('GET', `/catalog/products/${product.slug}`)).status); looks++; } }));
  // Si la base tarda más de un segundo, a propósito se entrega la última respuesta buena: en un equipo ahogado se mira otra vez
  const look = async () => {
    for (const waits: number[] = []; ;) {
      const start = performance.now(), both = await Promise.all([h.call('GET', `/catalog/products/${product.slug}`), h.call('GET', '/catalog/products')]), ms = performance.now() - start;
      expect(both.map((r) => r.status)).toEqual([200, 200]);
      if (ms < 990) return both;
      if (waits.push(Math.round(ms)) > 15) throw new Error(`Siempre tarda, y no debería: ${waits.join(', ')} ms`);
    }
  };
  try {
    for (let i = 1; i <= 25; i++) {
      const saved = await h.call('PUT', `/admin/catalog/products/${product.id}`, { ...admin, body: { name: `VERSION ${i}`, categoryId: category.id, variants: [{ label: 'x', price: i }] } });
      expect([saved.status, saved.body.name], JSON.stringify(saved.body)).toEqual([200, `VERSION ${i}`]);
      const [one, list] = await look();
      expect([one.body.name, one.body.minPrice, list.body.items[0].name]).toEqual([`VERSION ${i}`, i, `VERSION ${i}`]);
    }
  } finally { on = false; await crowd; }
  expect([...statuses]).toEqual([200]);
  expect(looks).toBeGreaterThan(50);
  // Aquí cuenta que lo guardado se vea, no la velocidad: en un equipo ocupado puede tardar
}, 90_000);
