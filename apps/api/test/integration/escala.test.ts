import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { DaysCounter } from '../../src/modules/orders/index.js';
import { startApp, type Harness } from './harness.js';

/**
 * Lo que hace que todo siga rápido con cualquier cantidad de datos: ninguna pantalla lee la base entera. Aquí no se mide
 * tiempo, que depende del equipo, sino cuántas filas lee cada consulta con miles guardadas. Una pantalla nueva entra sola.
 */
const PRODUCTS = 4_000, ORDERS = 8_000, PEOPLE = 4_000;
/** Lo más que puede leer y descartar una consulta: si pasa de aquí, le falta un índice. */
const DISCARDED = 1_000;
/** Lo que crece con cada visita, sin fin: de aquí no se lee más que esto, ni para contarlo. */
const ENDLESS = new Set(['orders', 'order_items', 'lesson_views']), READ = 1_000;
/** Cuenta persona por persona. Por eso nadie la espera: ver `stats` en capacitaciones. */
const COUNTS_ALL = new Set(['/admin/training/stats']);

let h: Harness, cookie: string, asked: { text: string; values: unknown[] }[] = [];
const original = pg.Client.prototype.query as (...args: unknown[]) => unknown;

const KEY = 'llave-del-bot-solo-para-estas-pruebas';
beforeAll(async () => {
  process.env.BOT_KEY = KEY; h = await startApp(); await h.reset();
  ({ cookie } = await h.admin());
  // Con su propia conexión: la de la API corta a los 5 s
  const fill = new pg.Client({ connectionString: process.env.DATABASE_URL }), run = (sql: string) => fill.query(sql);
  await fill.connect();
  await run(`INSERT INTO categories (id, slug, name, position) SELECT gen_random_uuid(), 'linea-' || n, 'LINEA ' || n, n FROM generate_series(1, 20) n`);
  await run(`INSERT INTO products (id, sku, slug, name, category_id, position, min_price, max_price, variant_count, search_text, image_urls, status, updated_at)
    SELECT gen_random_uuid(), 'S' || n, 'p-' || n, 'PRODUCTO ' || n, (SELECT id FROM categories WHERE position = 1 + n % 20), n, n, n, 1, 'producto ' || n || ' tv' || n % 200, CASE WHEN n % 500 = 0 THEN '{}'::text[] ELSE ARRAY['https://x.test/' || n] END, (CASE WHEN n % 50 = 0 THEN 'DRAFT' ELSE 'ACTIVE' END)::"ProductStatus", now()
    FROM generate_series(1, ${PRODUCTS}) n`);
  await run(`INSERT INTO variants (id, product_id, label, price) SELECT gen_random_uuid(), id, '30 DIAS', CASE WHEN position % 400 = 0 THEN NULL ELSE position END FROM products`);
  await run('ANALYZE products, variants, categories');
  await run(`INSERT INTO orders (id, code, idempotency_key, total, created_at) SELECT gen_random_uuid(), 'C' || lpad(n::text, 7, '0'), gen_random_uuid(), 0, now() - n * interval '1 hour' FROM generate_series(1, ${ORDERS}) n`);
  await run(`INSERT INTO order_items (id, order_id, variant_id, product_name, variant_label, quantity)
    SELECT gen_random_uuid(), o.id, v.id, p.name, '30 DIAS', 1 FROM (SELECT id, row_number() OVER () AS n FROM orders) o JOIN products p ON p.position = 1 + o.n % 300 JOIN variants v ON v.product_id = p.id`);
  await run(`INSERT INTO applicants (id, name, phone, document, policy, created_at) SELECT gen_random_uuid(), 'Persona ' || n, (573000000000 + n * 7919)::text, (10000000 + n)::text, 'v', now() - n * interval '1 minute' FROM generate_series(1, ${PEOPLE}) n`);
  await run(`INSERT INTO referrals (id, code, referrer_name, referrer_phone, name, phone, created_at) SELECT gen_random_uuid(), 'R' || lpad(n::text, 7, '0'), 'Distribuidor ' || n, (573100000000 + n * 7919)::text, 'Persona ' || n, (573000000000 + n * 7919)::text, now() - n * interval '1 minute' FROM generate_series(1, ${PEOPLE}) n`);
  await run(`INSERT INTO courses (id, slug, title, published) VALUES (gen_random_uuid(), 'curso', 'Curso', true)`);
  await run(`INSERT INTO lessons (id, course_id, title, position) SELECT gen_random_uuid(), id, 'Pieza ' || n, n FROM courses, generate_series(1, 4) n`);
  await run(`INSERT INTO lesson_views (lesson_id, visitor_id) SELECT l.id, gen_random_uuid() FROM lessons l, generate_series(1, ${PEOPLE / 4})`);
  // La mitad de lo que dijo Dropi sigue por decidir, y la otra mitad ya se decidió en tandas
  await run(`UPDATE variants SET supplier = 'Proveedor ' || (price % 40), warehouse = 'CALI' WHERE price IS NOT NULL`);
  await run(`INSERT INTO supply_reports (id, stocked, rows) SELECT gen_random_uuid(), true, ${PRODUCTS} FROM generate_series(1, 50)`);
  await run(`INSERT INTO supply_changes (id, kind, state, sku, name, supplier, product_id, odd, undo, batch, decided_by, decided_at)
    SELECT gen_random_uuid(), (ARRAY['gone', 'price', 'sold_out', 'moved'])[1 + n % 4], s, p.sku, p.name, 'Proveedor ' || n % 40, p.id, n % 90 = 0, CASE WHEN s = 'APPLIED' THEN '{}'::jsonb END, CASE WHEN s = 'APPLIED' THEN md5((n / 100)::text)::uuid END, 'Ana', CASE WHEN s = 'APPLIED' THEN now() - (n / 100) * interval '1 day' END
    FROM (SELECT *, position AS n FROM products) p, unnest(ARRAY['PENDING', 'APPLIED']) s`);
  await new DaysCounter(h.db).run();
  // También pone al día los índices de búsqueda, como hace sola la base en producción
  await run('VACUUM ANALYZE'); await fill.end();
  pg.Client.prototype.query = function (this: unknown, ...args: unknown[]) {
    const q = args[0] as { text?: string; values?: unknown[] };
    if (q?.text && /^\s*(SELECT|WITH)\b/i.test(q.text)) asked.push({ text: q.text, values: (args[1] as unknown[] | undefined) ?? q.values ?? [] });
    return original.apply(this, args);
  } as never;
});
afterAll(async () => {
  delete process.env.BOT_KEY; pg.Client.prototype.query = original as never;
  await h.db.$executeRawUnsafe('TRUNCATE orders, order_days, products, categories, applicants, referrals, courses, supply_reports, supply_changes CASCADE');
  await h.app.close();
});

interface Node { 'Relation Name'?: string; 'Actual Rows': number; 'Actual Loops': number; 'Rows Removed by Filter'?: number; 'Rows Removed by Index Recheck'?: number; Plans?: Node[] }
const flat = (node: Node): Node[] => [node, ...(node.Plans ?? []).flatMap(flat)];

/** Lo que leyó de más cada consulta que hizo una pantalla. */
async function excess(url: string) {
  asked = [];
  const { status, body } = await h.call('GET', url, { cookie, headers: { 'x-bot-key': KEY } });
  expect(status, `${url} ${JSON.stringify(body)?.slice(0, 200)}`).toBe(200);
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL }), found: string[] = [], queries = asked;
  // Con tan pocos datos leer de corrido sale barato, y con millones no: aquí solo lo hace si no tiene otro camino
  await client.connect(); await client.query('SET enable_seqscan = off');
  try {
    for (const { text, values } of queries) {
      const { rows } = await original.call(client, `EXPLAIN (ANALYZE, TIMING OFF, FORMAT JSON) ${text}`, values) as { rows: { 'QUERY PLAN': [{ Plan: Node }] }[] };
      const read = new Map<string, number>();
      for (const node of flat(rows[0]!['QUERY PLAN'][0].Plan)) {
        const table = node['Relation Name'], loops = node['Actual Loops'];
        if (!table) continue;
        const thrown = ((node['Rows Removed by Filter'] ?? 0) + (node['Rows Removed by Index Recheck'] ?? 0)) * loops;
        if (thrown > DISCARDED) found.push(`${url}: leyó y descartó ${thrown} filas de ${table}: ${text.slice(0, 300)}`);
        read.set(table, (read.get(table) ?? 0) + node['Actual Rows'] * loops + thrown);
      }
      if (!COUNTS_ALL.has(url)) for (const [table, n] of read) if (ENDLESS.has(table) && n > READ) found.push(`${url}: leyó ${n} filas de ${table}: ${text.slice(0, 300)}`);
    }
  } finally { await client.end(); }
  return { found, queries: queries.length };
}

it('ninguna pantalla lee la base entera', async () => {
  // Las que no llevan parámetros, todas. `cambios` es entre la API y la web, y lleva su clave
  const plain = h.routes().filter((r) => r.method === 'GET' && !r.path.includes(':') && !/^\/(cambios|health|media|support\/sync)|\/photo$|^\/$/.test(r.path)).map((r) => r.path);
  const found = await Promise.all([1, 2].map((id) => h.db.product.findFirstOrThrow({ where: { position: id } })));
  const course = await h.db.course.findFirstOrThrow({ include: { lessons: true } });
  const more = [
    ...['price_asc', 'price_desc', 'newest', 'name'].flatMap((sort) => [`/catalog/products?sort=${sort}`, `/catalog/products?category=linea-3&sort=${sort}`]),
    ...['3999', '3999&sort=name', 'tv', 't', 'tv77', 'nada+de+esto'].map((q) => `/catalog/products?q=${q}`), '/catalog/slugs/0', `/catalog/products/${found[0]!.slug}`,
    ...['status=ACTIVE', 'issue=no_price', 'issue=no_image', 'q=3999', 'category=linea-3&status=DRAFT', 'sort=name'].map((q) => `/admin/catalog/products?${q}`), `/admin/catalog/products/${found[1]!.id}`,
    ...['TODAY', 'WEEK', 'MONTH'].flatMap((p) => [`/admin/orders?period=${p}`, `/admin/orders/top?period=${p}`]), ...['DAY', 'WEEK', 'MONTH'].map((by) => `/admin/orders/trend?by=${by}`),
    ...['C0004321', 'PRODUCTO+99', 'nada'].map((q) => `/admin/orders?q=${q}`),
    ...['status=NEW', 'q=Persona+3210', 'q=3000791', 'q=nadie'].flatMap((q) => [`/admin/applicants?${q}`, `/admin/referrals?${q}`]),
    ...['kind=gone', 'kind=price&odd=true', 'kind=moved&supplier=Proveedor+7', 'page=9'].map((q) => `/admin/assistant/changes?${q}`),
    `/training/courses/${course.slug}`, `/training/lessons/${course.lessons[0]!.id}`, `/admin/training/courses/${course.id}/survey`,
  ];
  const urls = [...new Set([...plain, ...more])], bad: string[] = [];
  let queries = 0;
  for (const url of urls) { const r = await excess(url); queries += r.queries; bad.push(...r.found); }
  expect(bad).toEqual([]);
  // Si un día las consultas dejaran de pasar por aquí, esto no vigilaría nada
  expect([urls.length > 40, queries > urls.length]).toEqual([true, true]);
}, 60_000);
