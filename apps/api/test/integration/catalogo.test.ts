import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startApp, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => { h = await startApp(); });
afterAll(() => h.app.close());
beforeEach(() => h.reset());

describe('catálogo', () => {
  it('lo que edita el dueño se ve de inmediato, pese a la caché', async () => {
    const { product, category, admin } = await h.catalog();
    const list = () => h.call('GET', '/catalog/products');
    expect((await list()).body.items[0]).toMatchObject({ name: 'NETFLIX PANTALLA', minPrice: 8000, maxPrice: 15000, variantCount: 2 });
    const res = await h.call('PUT', `/admin/catalog/products/${product.id}`, { cookie: admin.cookie, body: { name: 'NETFLIX 4K', categoryId: category.id, variants: [{ label: '30 DIAS', price: 9000 }] } });
    expect(res.body.slug).toBe(product.slug);
    expect(res.body.variants[0].id).toBe(product.variants.find((v: { label: string }) => v.label === '30 DIAS').id);
    expect((await list()).body.items[0]).toMatchObject({ name: 'NETFLIX 4K', minPrice: 9000, maxPrice: 9000 });
  });
  it('cada cambio dice qué páginas rehacer, y ninguna de más', async () => {
    const { category, admin, create, product } = await h.catalog(), put = (id: string, over: object) => h.call('PUT', `/admin/catalog/products/${id}`, { cookie: admin.cookie, body: { name: product.name, categoryId: category.id, status: 'ACTIVE', variants: [{ label: '30 DIAS', price: 9000 }], ...over } });
    const line = await h.db.category.create({ data: { slug: 'digital', name: 'DIGITAL' } }); await h.db.category.update({ where: { id: category.id }, data: { parentId: line.id } });
    const other = await h.db.category.create({ data: { slug: 'viajes', name: 'VIAJES' } });
    const key = { 'x-web-key': process.env.WEB_SERVER_KEY! }, ficha = `catalog:p:${product.slug}`, streaming = ['catalog:en:', 'catalog:en:digital', 'catalog:en:streaming'];
    /** Lo anotado por lo que se haga aquí, sin lo de antes. */
    const marks = async (run: () => Promise<unknown>) => { await h.redis.del('cambios'); await run(); return (await h.call('GET', '/cambios?desde=0', { headers: key })).body.changes.map(([tag]: [string]) => tag).filter((t: string) => t !== 'inicio').toSorted(); };

    expect(await marks(() => put(product.id, {})), 'un precio: su ficha y las listas donde sale').toEqual([...streaming, ficha]);
    expect(await marks(() => put(product.id, { categoryId: other.id })), 'mudarlo: las de los dos lados, y cuántos hay en cada una').toEqual(['catalog:arbol', ...streaming, 'catalog:en:viajes', ficha]);
    let draft!: { id: string; slug: string };
    expect(await marks(async () => { draft = (await create({ name: 'OTRO', status: 'DRAFT' })).body; await h.call('PATCH', '/admin/catalog/products', { cookie: admin.cookie, body: { ids: [draft.id], priceChangePercent: 10 } }); }), 'un borrador no se ve').toEqual([]);
    expect(await marks(() => h.call('PATCH', '/admin/catalog/products', { cookie: admin.cookie, body: { ids: [draft.id], status: 'ACTIVE' } })), 'publicarlo').toEqual(['catalog:arbol', ...streaming, `catalog:p:${draft.slug}`]);
    expect(await marks(() => h.call('DELETE', `/admin/catalog/products/${draft.id}`, { cookie: admin.cookie })), 'borrarlo').toEqual(['catalog:arbol', ...streaming, `catalog:p:${draft.slug}`]);
    expect(await marks(() => h.call('PUT', '/admin/catalog/categories/order', { cookie: admin.cookie, body: { parentId: null, ids: [other.id, line.id] } })), 'ordenar').toEqual(['catalog:arbol']);
    expect(await marks(() => h.call('PUT', '/admin/catalog/categories/order', { cookie: admin.cookie, body: { parentId: line.id, ids: [other.id] } })), 'mudarla puede ocultar toda su rama').toEqual(['catalog']);
    await h.call('PUT', '/admin/catalog/categories/order', { cookie: admin.cookie, body: { parentId: null, ids: [other.id] } });
    expect(await marks(() => h.call('PUT', `/admin/catalog/categories/${other.id}`, { cookie: admin.cookie, body: { name: 'TURISMO', slug: 'viajes', parentId: null } })), 'cambiar una categoría').toEqual(['catalog']);
    expect((await h.call('GET', '/cambios')).status, 'solo para la web').toBe(404);
  });
  it('las direcciones de todas las fichas, sin lo que no se ve', async () => {
    const { create, product } = await h.catalog(); await create({ name: 'BORRADOR', status: 'DRAFT' });
    expect([(await h.call('GET', '/catalog/slugs/0')).body, (await h.call('GET', '/catalog/slugs/1')).body, (await h.call('GET', '/catalog/slugs/x')).status]).toEqual([[product.slug], [], 400]);
  });
  it('la tarjeta trae los plazos en orden y avisa si todo está agotado', async () => {
    const { create } = await h.catalog();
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
    const { create, category, product, admin } = await h.catalog();
    const draft = (await create({ name: 'SECRETO', status: 'DRAFT' })).body;
    expect((await h.call('GET', `/catalog/products/${draft.slug}`)).status).toBe(404);
    expect((await h.call('GET', '/catalog/products?q=secreto')).body.total).toBe(0);
    await h.call('PUT', `/admin/catalog/categories/${category.id}`, { cookie: admin.cookie, body: { name: 'STREAMING', isActive: false } });
    expect((await h.call('GET', '/catalog/products')).body.total).toBe(0);
    expect((await h.call('GET', `/catalog/products/${product.slug}`)).status).toBe(404);
    expect((await h.call('GET', '/catalog/categories')).body).toEqual([]);
  });
  it('busca sin tildes, por palabras sueltas, y trata % como texto', async () => {
    const { create } = await h.catalog();
    await create({ name: 'MÚSICA YOUTUBE PREMIUM', sku: 'YT' });
    const total = async (q: string) => (await h.call('GET', `/catalog/products?q=${encodeURIComponent(q)}`)).body.total;
    expect([await total('premium musica'), await total('MÚSICA'), await total('inexistente'), await total("' OR 1=1 --")]).toEqual([1, 1, 0, 0]);
    // Una o dos letras son el comienzo de una palabra, no un pedazo de cualquiera: "ti" no trae "paTIo"
    await create({ name: 'TV BOX PATIO', sku: 'CAJA' });
    expect([await total('tv'), await total('tv bo'), await total('yo'), await total('ou'), await total('ti'), await total('n')]).toEqual([1, 1, 1, 0, 0, 1]);
  });
  it('una búsqueda va de lo más parecido a lo menos, y da igual escribir en plural', async () => {
    const { create } = await h.catalog();
    const NAMES = ['COLLAR LÁSER', 'COMBO TAPETE Y OLLA', 'OLLAS X3', 'OLLA ELÉCTRICA GRANDE', 'SOPORTE PARA OLLA ELÉCTRICA', 'OLLA ARROCERA ELÉCTRICA'];
    for (const [position, name] of NAMES.entries()) await create({ name, sku: `O${position}`, position });
    const names = async (query: string) => (await h.call('GET', `/catalog/products?${query}`)).body.items.map((p: { name: string }) => p.name);
    const [collar, combo, set, big, stand, rice] = NAMES;
    expect(await names('q=olla')).toEqual([big, rice, set, combo, stand, collar]);
    expect(await names('q=ollas')).toEqual([set, big, rice, combo, stand, collar]);
    expect(await names('q=olla+electrica')).toEqual([big, rice, stand]);
    // Por páginas no se repite ni se pierde ninguno, y con un orden escogido manda ese
    expect([...await names('q=olla&pageSize=4'), ...await names('q=olla&pageSize=4&page=2')]).toEqual(await names('q=olla'));
    expect(await names('q=olla&sort=name')).toEqual([...NAMES].sort((a, b) => a.localeCompare(b, 'es')));
  });
  it('la lista trae cada foto en miniatura, ya escrita; sin foto propia, nada', async () => {
    const { create } = await h.catalog(), dir = 'img/0123456789abcdef-700x700-0a1f3c';
    await mkdir(join(process.env.MEDIA_DIR!, dir), { recursive: true }); await writeFile(join(process.env.MEDIA_DIR!, dir, 'mini.webp'), 'foto');
    await create({ name: 'CON', imageUrls: [`https://web.test/media/${dir}/700.webp`] });
    await create({ name: 'PERDIDA', imageUrls: [`https://web.test/media/${dir.replace('0123', '9999')}/700.webp`] });
    await create({ name: 'AJENA', imageUrls: ['https://a.co/1.jpg'] });
    const { items } = (await h.call('GET', '/catalog/products?sort=name')).body as { items: { name: string; mini: string | null }[] };
    expect(items.map((p) => [p.name, p.mini])).toEqual([['AJENA', null], ['CON', `data:image/webp;base64,${Buffer.from('foto').toString('base64')}`], ['NETFLIX PANTALLA', null], ['PERDIDA', null]]);
  });
  it('ordena por precio dejando "Consultar" al final', async () => {
    const { create } = await h.catalog();
    await create({ name: 'HOTEL', variants: [{ label: 'x', price: null }] });
    await create({ name: 'BARATO', variants: [{ label: 'x', price: 100 }] });
    const names = async (sort: string) => (await h.call('GET', `/catalog/products?sort=${sort}`)).body.items.map((p: { name: string }) => p.name);
    expect(await names('price_asc')).toEqual(['BARATO', 'NETFLIX PANTALLA', 'HOTEL']);
    expect(await names('price_desc')).toEqual(['NETFLIX PANTALLA', 'BARATO', 'HOTEL']);
  });
  it('el panel cuenta por estado y encuentra lo incompleto, incluidas subcategorías', async () => {
    const { create, category, admin } = await h.catalog();
    const child = (await h.call('POST', '/admin/catalog/categories', { ...admin, body: { name: 'HIJA', parentId: category.id } })).body;
    await create({ name: 'SIN PRECIO', status: 'DRAFT', categoryId: child.id, imageUrls: ['https://a.co/1.jpg'], variants: [{ label: 'x', price: null }] });
    const list = async (query: string) => (await h.call('GET', `/admin/catalog/products?${query}`, admin)).body;
    expect(await list('category=streaming&status=DRAFT')).toMatchObject({ total: 1, counts: { DRAFT: 1, ACTIVE: 1, ARCHIVED: 0 }, items: [{ name: 'SIN PRECIO' }] });
    expect((await list('issue=no_price')).items.map((p: { name: string }) => p.name)).toEqual(['SIN PRECIO']);
    expect((await list('issue=no_image')).items.map((p: { name: string }) => p.name)).toEqual(['NETFLIX PANTALLA']);
    expect((await list('category=no-existe')).total).toBe(0);
    expect([(await list('issue=no_review')).total, (await list('issue=no_review&q=netflix')).total, (await list('issue=no_review&q=nada')).total]).toEqual([2, 1, 0]);
  });
  it('cambia precios en lote y redondea a $100', async () => {
    const { product, admin } = await h.catalog();
    await h.call('PATCH', '/admin/catalog/products', { cookie: admin.cookie, body: { ids: [product.id], priceChangePercent: 7.3 } });
    expect((await h.call('GET', `/catalog/products/${product.slug}`)).body).toMatchObject({ minPrice: 8600, maxPrice: 16100 });
  });
  it('ordena y muda categorías de una vez, y cuenta lo publicado', async () => {
    const { create, category, admin } = await h.catalog();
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
    const { category, admin } = await h.catalog();
    const child = (await h.call('POST', '/admin/catalog/categories', { cookie: admin.cookie, body: { name: 'HIJA', parentId: category.id } })).body;
    expect((await h.call('DELETE', `/admin/catalog/categories/${category.id}`, { cookie: admin.cookie })).status).toBe(409);
    expect((await h.call('PUT', `/admin/catalog/categories/${category.id}`, { cookie: admin.cookie, body: { name: 'S', parentId: child.id } })).status).toBe(400);
  });
});
