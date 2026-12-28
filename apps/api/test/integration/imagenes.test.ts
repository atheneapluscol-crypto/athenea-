import { mkdtemp } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { ownImage } from '@athenea/contracts';
import { download } from '../../src/modules/images/download.js';
import { ImagesService } from '../../src/modules/images/images.service.js';
import { createStorage, type FileStorage } from '../../src/platform/storage.js';
import { CatalogWriteService } from '../../src/modules/catalog/index.js';
import { TrainingService } from '../../src/modules/training/index.js';
import { loadConfig } from '../../src/platform/config.js';
import { startApp, type Harness } from './harness.js';

let h: Harness, images: ImagesService, own: FileStorage;
/** El sitio viejo, de verdad: cuántas fotos le han pedido y cuáles ya no tiene. */
let OLD = '', asked = 0;
const old = createServer((req, res) => {
  asked++;
  if (req.url!.includes('rota')) return void res.writeHead(404).end();
  void sharp({ create: { width: 700, height: 700, channels: 3, background: { r: req.url!.length, g: 40, b: 90 } } }).png().toBuffer().then((body) => res.end(body));
});
beforeAll(async () => {
  await new Promise<void>((r) => old.listen(0, '127.0.0.1', r)); OLD = `http://127.0.0.1:${(old.address() as AddressInfo).port}`;
  h = await startApp();
  const storage = createStorage(loadConfig({ DATABASE_URL: 'x', REDIS_URL: 'x', MEDIA_DIR: await mkdtemp(join(tmpdir(), 'athenea-')), MEDIA_PUBLIC_URL: 'https://sitio.co/media' }));
  own = storage!;
  images = new ImagesService(h.db, h.app.get(CatalogWriteService), h.app.get(TrainingService), storage, (url) => download(url, true));
});
afterAll(async () => { await h.app.close(); old.closeAllConnections(); old.close(); });
beforeEach(async () => { await h.reset(); asked = 0; });

const seed = async (imageUrls: string[]) => {
  const category = await h.db.category.create({ data: { slug: 'juegos', name: 'JUEGOS', imageUrl: `${OLD}/categoria.jpg` } });
  const admin = await h.admin();
  const product = (await h.call('POST', '/admin/catalog/products', { cookie: admin.cookie, body: { name: 'GAME PASS', categoryId: category.id, imageUrls, variants: [{ label: '30 DIAS', price: 1000 }] } })).body;
  return { admin, category, product };
};
const shown = async (slug: string) => (await h.call('GET', `/catalog/products/${slug}`)).body.imageUrls as string[];

it('cambia los enlaces de todo el sitio por copias propias, en su orden, y se ve enseguida', async () => {
  const { product, admin } = await seed([`${OLD}/a.jpg`, `${OLD}/bb.jpg`]);
  await h.call('POST', '/admin/training/courses', { cookie: admin.cookie, body: { title: 'Curso', published: true, coverUrl: `${OLD}/portada-curso.jpg` } });
  await shown(product.slug);
  expect(await images.sync()).toEqual({ ready: 4, failed: 0, more: false });
  const urls = await shown(product.slug);
  expect(urls.map((u) => ownImage(u)?.widths)).toEqual([[160, 320, 480, 640, 700], [160, 320, 480, 640, 700]]);
  const rows = await h.db.image.findMany();
  expect(urls[0]).toBe(rows.find((r) => r.source.endsWith('/a.jpg'))!.url);
  const course = (await h.call('GET', '/training/courses')).body[0], category = (await h.call('GET', '/catalog/categories')).body[0];
  for (const url of [course.coverUrl, category.imageUrl]) expect(ownImage(url)).not.toBeNull();
  // Ya no queda nada por hacer: revisar de nuevo no descarga
  asked = 0;
  expect(await images.sync()).toEqual({ ready: 0, failed: 0, more: false });
  expect(asked).toBe(0);
});

it('la que el dueño subió se toma del disco, sin salir a internet', async () => {
  await own.put({ key: 'media/subida.png', body: await sharp({ create: { width: 700, height: 700, channels: 3, background: '#123456' } }).png().toBuffer() });
  const { product } = await seed(['https://sitio.co/media/media/subida.png', 'https://sitio.co/media/media/no-esta.png']);
  asked = 0;
  expect(await images.sync()).toEqual({ ready: 2, failed: 1, more: false });
  // La única que se pidió afuera es la de la categoría
  expect(asked).toBe(1);
  expect((await shown(product.slug)).map((u) => Boolean(ownImage(u)))).toEqual([true, false]);
});

it('con cientos pendientes trabaja por tandas, y la foto que el dueño acaba de poner no espera detrás', async () => {
  const { category } = await seed([]);
  await h.db.$executeRaw`INSERT INTO products (id, sku, slug, name, image_urls, category_id, position, search_text, updated_at)
    SELECT gen_random_uuid(), 'S' || i, 's-' || i, 'P' || i, ARRAY['https://viejo.co/' || i || '.jpg'], ${category.id}::uuid, i, 'p', now() - interval '1 hour' FROM generate_series(1, 260) i`;
  await h.db.product.update({ where: { sku: 'S255' }, data: { name: 'EDITADO' } });
  const asked: string[] = [], tiny = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#123' } }).png().toBuffer();
  const many = new ImagesService(h.db, h.app.get(CatalogWriteService), h.app.get(TrainingService), { publicUrl: 'https://sitio.co/media', put: async () => undefined, read: () => null } as never, async (url) => { asked.push(url); return tiny; });
  expect(await many.sync()).toEqual({ ready: 240, failed: 0, more: true });
  // La de la categoría y la recién guardada, y después en el orden del catálogo
  expect(asked.slice(0, 2).toSorted()).toEqual([`${OLD}/categoria.jpg`, 'https://viejo.co/255.jpg'].toSorted());
  expect(new Set(asked.slice(2))).toEqual(new Set(Array.from({ length: 238 }, (_, i) => `https://viejo.co/${i + 1}.jpg`)));
  expect(await many.sync()).toEqual({ ready: 21, failed: 0, more: false });
}, 30_000);

it('volver a subir el mismo enlace no lo descarga otra vez', async () => {
  const { product, admin, category } = await seed([`${OLD}/a.jpg`]);
  await images.sync();
  const [own] = await shown(product.slug);
  await h.call('PUT', `/admin/catalog/products/${product.id}`, { cookie: admin.cookie, body: { name: 'GAME PASS', categoryId: category.id, imageUrls: [`${OLD}/a.jpg`], variants: [{ label: '30 DIAS', price: 1000 }] } });
  asked = 0;
  await images.sync();
  expect(await shown(product.slug)).toEqual([own]);
  expect(asked).toBe(0);
});

it('una imagen rota no frena a las demás, conserva su enlace y se reintenta más tarde', async () => {
  const { product } = await seed([`${OLD}/rota.jpg`, `${OLD}/a.jpg`]);
  expect(await images.sync()).toEqual({ ready: 2, failed: 1, more: false });
  const urls = await shown(product.slug);
  expect(urls[0]).toBe(`${OLD}/rota.jpg`);
  expect(ownImage(urls[1]!)).not.toBeNull();
  const broken = await h.db.image.findUniqueOrThrow({ where: { source: `${OLD}/rota.jpg` } });
  expect([broken.attempts, broken.error, broken.nextTryAt! > new Date()]).toEqual([1, 'El sitio de la imagen respondió 404', true]);
  asked = 0;
  await images.sync();
  expect(asked).toBe(0);
  await h.db.image.update({ where: { source: broken.source }, data: { nextTryAt: new Date(0) } });
  await images.sync();
  expect(asked).toBe(1);
});

it('un candado sin fecha no las detiene para siempre', async () => {
  await seed([`${OLD}/a.jpg`]);
  await h.db.image.create({ data: { source: 'lock', nextTryAt: null } });
  expect((await images.sync()).failed).toBe(0);
  expect(asked).toBeGreaterThan(0);
});

it('dos procesos a la vez no traen lo mismo dos veces', async () => {
  await seed([`${OLD}/a.jpg`]);
  await Promise.all([images.sync(), images.sync(), images.sync()]);
  expect(asked).toBe(2);
});
