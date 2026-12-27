import { randomUUID } from 'node:crypto';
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
