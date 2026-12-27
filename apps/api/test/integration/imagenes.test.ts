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
import { createStorage } from '../../src/modules/images/storage.js';
import { CatalogWriteService } from '../../src/modules/catalog/index.js';
import { SiteService } from '../../src/modules/site/index.js';
import { SITE_DEFAULTS } from '../../src/modules/site/defaults.js';
import { TrainingService } from '../../src/modules/training/index.js';
import { loadConfig } from '../../src/platform/config.js';
import { startApp, type Harness } from './harness.js';

let h: Harness, images: ImagesService;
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
  images = new ImagesService(h.db, h.app.get(CatalogWriteService), h.app.get(TrainingService), h.app.get(SiteService), storage, (url) => download(url, true));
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
  await h.call('PUT', '/admin/site/hero', { cookie: admin.cookie, body: { ...SITE_DEFAULTS.hero, bannerUrl: `${OLD}/banner-largo.jpg` } });
  await h.call('POST', '/admin/training/courses', { cookie: admin.cookie, body: { title: 'Curso', published: true, coverUrl: `${OLD}/portada-curso.jpg` } });
  await shown(product.slug);
  expect(await images.sync()).toEqual({ ready: 5, failed: 0 });
  const urls = await shown(product.slug);
  expect(urls.map((u) => ownImage(u)?.widths)).toEqual([[160, 320, 640, 700], [160, 320, 640, 700]]);
  const rows = await h.db.image.findMany();
  expect(urls[0]).toBe(rows.find((r) => r.source.endsWith('/a.jpg'))!.url);
  const site = (await h.call('GET', '/site')).body, course = (await h.call('GET', '/training/courses')).body[0], category = (await h.call('GET', '/catalog/categories')).body[0];
  for (const url of [site.hero.bannerUrl, course.coverUrl, category.imageUrl]) expect(ownImage(url)).not.toBeNull();
  // Ya no queda nada por hacer: revisar de nuevo no descarga
  asked = 0;
  expect(await images.sync()).toEqual({ ready: 0, failed: 0 });
  expect(asked).toBe(0);
});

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
  expect(await images.sync()).toEqual({ ready: 2, failed: 1 });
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

it('dos procesos a la vez no traen lo mismo dos veces', async () => {
  await seed([`${OLD}/a.jpg`]);
  await Promise.all([images.sync(), images.sync(), images.sync()]);
  expect(asked).toBe(2);
});
