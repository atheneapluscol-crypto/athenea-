// En qué se distinguen dos sitios, según lo que ve un visitante. Antes de dar algo por publicado, y después.
//   node deploy/comparar.mjs [local] [publicado]
const [A = 'http://localhost:3100', B = 'https://atheneaplus.com'] = process.argv.slice(2);
const get = async (site, path) => { const res = await fetch(`${site}/api${path}`); if (!res.ok) throw new Error(`${site}${path} respondió ${res.status}`); return res.json(); };
// El mismo contenido con los campos en otro orden es el mismo
const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
/** Una línea por cosa, con lo que se le nota a quien mira: ni números internos ni direcciones de archivos. */
async function look(site) {
  // Dos con el mismo nombre (la misma sesión cada semana) son dos, no una. El número va tras un signo que ningún nombre puede traer
  const lines = new Map(), put = (kind, name, value) => { let key = `${kind}: ${name}`; for (let n = 2; lines.has(key); n++) key = `${kind}: ${name}\0(${n})`; lines.set(key, JSON.stringify(sorted(value))); };
  const [texts, courses, live, tree] = await Promise.all(['/site', '/training/courses', '/training/live', '/catalog/categories'].map((path) => get(site, path)));
  for (const [key, value] of Object.entries(texts)) put('texto', key, value);
  for (const c of courses) put('capacitación', c.title, [c.initial ? 'inicial' : 'opcional', c.description, c.lessons.map((l) => [l.kind, l.title, l.summary])]);
  for (const s of live) put('sesión', s.title, [s.startsAt, s.minutes]);
  const walk = (nodes, under = '') => nodes.forEach((c) => { put('categoría', under + c.name, c.productCount); walk(c.children, `${under}${c.name} > `); });
  walk(tree);
  for (let page = 1, seen = 0; ; page++) {
    const { items, total } = await get(site, `/catalog/products?pageSize=48&page=${page}`);
    for (const p of items) put('producto', `${p.name} (${p.slug})`, [p.category.name, p.minPrice, p.maxPrice, p.variantCount, p.options, p.available, p.imageUrl !== null]);
    if (!items.length || (seen += items.length) >= total) break;
  }
  return lines;
}
const [here, there] = await Promise.all([look(A), look(B)]);
const short = (v) => (v === undefined ? 'no está' : v.length > 160 ? `${v.slice(0, 160)}…` : v);
const apart = [...new Set([...here.keys(), ...there.keys()])].filter((key) => here.get(key) !== there.get(key));
for (const key of apart) console.log(`${key.replace('\0', ' ')}\n   ${A}: ${short(here.get(key))}\n   ${B}: ${short(there.get(key))}`);
console.log(apart.length ? `${apart.length} diferencias entre ${here.size} cosas revisadas` : `Iguales: ${here.size} cosas revisadas`);
process.exit(apart.length ? 1 : 0);
