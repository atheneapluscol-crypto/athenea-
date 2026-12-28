/**
 * Prueba de carga contra la API compilada, con Postgres y Redis reales y 50.000 productos.
 *   npm run build && npm run load            (todo, ~80 s)
 *   npm run load -- catalogo mezcla          (solo algunos escenarios)
 * Cada petición llega con una IP distinta, así los límites por IP también trabajan.
 *   PROFILE=1 npm run load -- busqueda       (además, las consultas SQL más costosas)
 * Falla si hay errores, respuestas 5xx o si el p99 supera el tope del escenario.
 */
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import autocannon from 'autocannon';
import { hash } from '@node-rs/argon2';
import { Redis } from 'ioredis';
import pg from 'pg';

const BASE = process.env.LOAD_PG ?? 'postgresql://athenea:athenea@127.0.0.1:55432';
const DB = 'athenea_load_test';
const PORT = 4099;
const URL_ = `http://127.0.0.1:${PORT}`;
const SECONDS = Number(process.env.SECONDS ?? 5);
const env = {
  ...process.env, NODE_ENV: 'production', LOG_LEVEL: 'silent', PORT: String(PORT), DATABASE_URL: `${BASE}/${DB}`,
  REDIS_URL: process.env.LOAD_REDIS ?? 'redis://127.0.0.1:56379/2', TRUSTED_PROXIES: '127.0.0.1', WEB_ORIGINS: '',
};

const admin = new pg.Client(`${BASE}/postgres`);
await admin.connect();
await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
await admin.query(`CREATE DATABASE ${DB}`);
execFileSync('npx', ['prisma', 'migrate', 'deploy'], { env, stdio: 'pipe' });
const db = new pg.Client(env.DATABASE_URL);
await db.connect();
await db.query(`INSERT INTO categories (id, slug, name) SELECT gen_random_uuid(), 'cat-'||i, 'CATEGORIA '||i FROM generate_series(1,48) i`);
await db.query(`INSERT INTO products (id, sku, slug, name, description, image_urls, category_id, min_price, max_price, variant_count, search_text, position, updated_at)
  SELECT gen_random_uuid(), 'P'||i, 'producto-'||i, 'PRODUCTO '||i, repeat('descripcion ', 40), ARRAY['https://a.co/'||i], (SELECT id FROM categories WHERE slug = 'cat-'||(1+i%48)), i*100, i*300, 3,
  (ARRAY['netflix pantalla','disney premium','game pass','musica youtube','licencia office'])[1+i%5]||' '||i, i, now() FROM generate_series(1,50000) i`);
await db.query(`INSERT INTO variants (id, product_id, label, price, position) SELECT gen_random_uuid(), p.id, n||' DIAS', p.min_price*n, n FROM products p, generate_series(1,3) n`);
const user = (await db.query(`INSERT INTO users (id, email, name, password_hash, updated_at) VALUES (gen_random_uuid(), 'carga@test.co', 'Carga', $1, now()) RETURNING id`, [await hash('clave-de-carga', { memoryCost: 19456, timeCost: 2, parallelism: 1 })])).rows[0].id;
// Un par de años de consultas: el panel debe abrir igual de rápido que el primer día
await db.query(`INSERT INTO orders (id, code, idempotency_key, total, created_at)
  SELECT gen_random_uuid(), 'V'||lpad(i::text, 7, '0'), gen_random_uuid(), 1000, now() - i * interval '7 minutes' FROM generate_series(1,100000) i`);
await db.query(`INSERT INTO order_items (id, order_id, product_name, variant_label, unit_price, quantity) SELECT gen_random_uuid(), id, 'PRODUCTO '||right(code, 4), '30 DIAS', 1000, 1 FROM orders`);
await db.query('ANALYZE');
if (process.env.PROFILE) await db.query('CREATE EXTENSION IF NOT EXISTS pg_stat_statements');
const variantIds = (await db.query('SELECT id FROM variants LIMIT 2000')).rows.map((r) => r.id);

const redis = new Redis(env.REDIS_URL);
await redis.flushdb(); // sin restos de una corrida anterior
const server = spawn('node', ['dist/main.js'], { env, stdio: ['ignore', 'inherit', 'inherit'] });
const rss = () => Math.round(Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${server.pid}/status`, 'utf8'))?.[1] ?? 0) / 1024);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const n = (max) => 1 + Math.floor(Math.random() * max);
const ip = () => `10.${n(250)}.${n(250)}.${n(250)}`;
const json = { 'content-type': 'application/json' };
let failed = false;
try {
  for (let i = 0; ; i++) {
    if (await fetch(`${URL_}/health/ready`).then((r) => r.ok, () => false)) break;
    if (i > 100) throw new Error('La API no arrancó');
    await new Promise((r) => setTimeout(r, 100));
  }
  const login = await fetch(`${URL_}/auth/login`, { method: 'POST', headers: json, body: JSON.stringify({ email: 'carga@test.co', password: 'clave-de-carga' }) });
  const cookie = login.headers.getSetCookie()[0].split(';')[0];

  const get = (path) => (req) => ({ ...req, method: 'GET', path: path(), headers: { ...req.headers, 'x-forwarded-for': ip() } });
  const order = (req) => ({
    ...req, method: 'POST', path: '/orders', headers: { ...json, 'x-forwarded-for': ip() },
    body: JSON.stringify({ idempotencyKey: randomUUID(), items: [{ variantId: pick(variantIds), quantity: n(5) }] }),
  });
  const list = () => `/catalog/products?page=${n(20)}&sort=${pick(['default', 'price_asc', 'newest'])}`;
  const product = () => `/catalog/products/producto-${n(50000)}`;
  const search = () => `/catalog/products?q=${pick(['netflix', 'disney', 'game', 'musica', 'office'])}%20${n(99)}`;

  // Antes de medir: cada ruta debe responder lo correcto. Medir errores rápidos no sirve.
  for (const [name, make, valid] of [
    ['catalogo', get(() => '/catalog/products'), (b) => b.total === 50000 && b.items[0].variantCount === 3],
    ['busqueda', get(() => '/catalog/products?q=netflix'), (b) => b.total === 10000],
    ['producto', get(() => '/catalog/products/producto-7'), (b) => b.variants.length === 3],
    ['pedido', order, (b) => b.total > 0 && b.message],
  ]) {
    const { path, ...init } = make({});
    const res = await fetch(URL_ + path, init);
    const body = await res.json();
    if (!valid(body)) throw new Error(`Comprobación previa "${name}": ${res.status} ${JSON.stringify(body).slice(0, 300)}`);
  }

  const scenarios = {
    portada: { connections: 100, p99: 150, requests: [{ setupRequest: get(() => '/site') }] },
    catalogo: { connections: 100, p99: 200, requests: [{ setupRequest: get(list) }] },
    // Entre 50.000 productos casi ninguno se repite: cada petición es una lectura a la base
    producto: { connections: 100, p99: 400, requests: [{ setupRequest: get(product) }] },
    busqueda: { connections: 50, p99: 500, requests: [{ setupRequest: get(search) }] },
    sesion: { connections: 50, p99: 250, requests: [{ setupRequest: (req) => ({ ...get(() => '/auth/me')(req), headers: { cookie, 'x-forwarded-for': ip() } }) }] },
    pedidos: { connections: 50, p99: 500, requests: [{ setupRequest: order }] },
    login: { connections: 20, p99: 1500, requests: [{ setupRequest: (req) => ({ ...req, method: 'POST', path: '/auth/login', headers: { ...json, 'x-forwarded-for': ip() }, body: JSON.stringify({ email: 'carga@test.co', password: 'clave-de-carga' }) }) }] },
    // Robots con direcciones que no existen: ninguna puede quedar guardada ni frenar a los demás
    inventado: { connections: 100, p99: 800, missing: true, requests: [{ setupRequest: get(() => `/catalog/products/no-existe-${n(1e9)}`) }, { setupRequest: get(() => `/catalog/products?page=${n(9000) + 900}`) }] },
    panel: { connections: 5, p99: 1500, requests: ['/admin/dashboard', '/admin/orders?page=3', '/admin/orders?period=MONTH', '/admin/orders/trend?by=MONTH', '/admin/catalog/products', '/admin/referrals', '/admin/training/stats', '/admin/orders?q=V0050123', '/admin/orders?q=producto%201234'].map((path) => ({ setupRequest: (req) => ({ ...req, method: 'GET', path, headers: { cookie, 'x-forwarded-for': ip() } }) })) },
    // El dueño edita sin parar mientras entra tráfico: la caché se vacía 10 veces por segundo
    edicion: { connections: 100, p99: 800, requests: [{ setupRequest: get(list) }], invalidate: true },
    // Avalancha: 1.000 conexiones a la vez con la mezcla de uso real
    mezcla: { connections: 1000, p99: 3000, requests: [...Array(4).fill({ setupRequest: get(list) }), ...Array(3).fill({ setupRequest: get(product) }), { setupRequest: get(() => '/site') }, { setupRequest: get(search) }, { setupRequest: order }] },
  };
  const wanted = process.argv.slice(2);
  const results = [];
  for (const [name, { p99, invalidate, missing, ...options }] of Object.entries(scenarios)) {
    if (wanted.length && !wanted.includes(name)) continue;
    const timer = invalidate && setInterval(() => redis.incr('v:catalog'), 100);
    const r = await autocannon({ url: URL_, duration: SECONDS, ...options });
    clearInterval(timer);
    const ok = r.errors === 0 && (missing ? r['5xx'] === 0 : r.non2xx === 0) && r['2xx'] > 0 && r.latency.p99 <= p99;
    failed ||= !ok;
    results.push({ escenario: name, conexiones: options.connections, 'pet/s': Math.round(r.requests.average), 'p50 ms': r.latency.p50, 'p99 ms': r.latency.p99, 'tope p99': p99, errores: r.errors, 'no 2xx': r.non2xx, 'RAM MB': rss(), ok: ok ? 'sí' : 'NO' });
  }
  console.table(results);
  const { rows: [check] } = await db.query(`SELECT count(*)::int AS pedidos, count(*) FILTER (WHERE o.total <> (SELECT sum(unit_price*quantity) FROM order_items i WHERE i.order_id = o.id))::int AS descuadrados FROM orders o`);
  console.log(`Pedidos guardados: ${check.pedidos}; con total descuadrado: ${check.descuadrados}`);
  failed ||= check.descuadrados > 0;
  if (process.env.PROFILE) {
    console.table((await db.query(`SELECT calls::int, round(mean_exec_time::numeric, 2) AS "ms media", round(total_exec_time::numeric) AS "ms total", left(regexp_replace(query, '\\s+', ' ', 'g'), 110) AS sql
      FROM pg_stat_statements WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database()) AND calls > 50 ORDER BY total_exec_time DESC LIMIT 7`)).rows);
  }
} finally {
  const closed = new Promise((r) => server.once('exit', r));
  server.kill('SIGTERM');
  const forced = setTimeout(() => { console.error('No cerró limpio en 10 s'); failed = true; server.kill('SIGKILL'); }, 10_000);
  await closed;
  clearTimeout(forced);
  await redis.flushdb();
  redis.disconnect();
  await db.end();
  await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
  await admin.end();
}
process.exitCode = failed ? 1 : 0;
