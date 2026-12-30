import { NestFactory } from '@nestjs/core';
import { readSheet } from 'read-excel-file/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkerModule } from '../../src/app.module.js';
import { CatalogWriteService } from '../../src/modules/catalog/catalog-write.service.js';
import { ImportsService } from '../../src/modules/imports/index.js';
import { startApp, type Harness } from './harness.js';

let h: Harness;
// Con la paciencia del proceso de tareas, que es quien aplica las cargas
beforeAll(async () => { process.env.DATABASE_TIMEOUT_MS = '120000'; h = await startApp(); });
afterAll(() => h.app.close());
beforeEach(() => h.reset());

describe('carga masiva', () => {
  const HEAD = 'sku;nombre;categoria;variante;precio;descripcion\n';
  const upload = async (csv: string, cookie: string) => h.upload('/admin/imports', cookie, 'productos.csv', csv);
  const apply = (id: string) => h.app.get(ImportsService).apply(id);

  it('vista previa, confirmación y aplicación por el proceso de tareas real', async () => {
    const admin = await h.admin();
    const { body: job } = await upload(`${HEAD}N1;NETFLIX;DIGITAL > STREAMING;30 DIAS;$ 8.000;Pantalla\nN1;NETFLIX;DIGITAL > STREAMING;60 DIAS;15000;Pantalla\nH1;HOTEL;VIAJES;;;`, admin.cookie);
    expect(job).toMatchObject({ status: 'READY', summary: { rows: 3, products: 2, created: 2, updated: 0, newCategories: ['DIGITAL > STREAMING', 'VIAJES'] } });
    expect(await h.db.product.count()).toBe(0);
    const worker = await NestFactory.createApplicationContext(WorkerModule, { logger: false });
    try {
      const both = await Promise.all([1, 2].map(() => h.call('POST', `/admin/imports/${job.id}/confirm`, { cookie: admin.cookie })));
      expect(both.map((r) => r.status).sort()).toEqual([202, 409]);
      await vi.waitFor(async () => expect((await h.call('GET', `/admin/imports/${job.id}`, { cookie: admin.cookie })).body.status).toBe('DONE'), { timeout: 10_000, interval: 50 });
    } finally { await worker.close(); }
    // El proceso de tareas es otro: esta API se entera en medio segundo
    await new Promise((r) => setTimeout(r, 550));
    const { items } = (await h.call('GET', '/catalog/products?sort=name')).body;
    expect(items).toMatchObject([{ name: 'HOTEL', minPrice: null }, { name: 'NETFLIX', minPrice: 8000, maxPrice: 15000, category: { slug: 'streaming' } }]);
  });
  it('con un solo error no se puede confirmar', async () => {
    const admin = await h.admin();
    const { body } = await upload(`${HEAD}N1;NETFLIX;A;;8000;\nN2;OTRO;A;;caro;`, admin.cookie);
    expect(body).toMatchObject({ status: 'INVALID', errors: [{ row: 3, column: 'precio' }] });
    expect((await h.call('POST', `/admin/imports/${body.id}/confirm`, { cookie: admin.cookie })).status).toBe(409);
  });
  it('actualiza por SKU: conserva enlace, agotados y columnas ausentes', async () => {
    const { admin, product, category } = await h.catalog();
    await h.call('PUT', `/admin/catalog/products/${product.id}`, { cookie: admin.cookie, body: { name: 'NETFLIX', description: 'Texto', categoryId: category.id, variants: [{ label: '30 DIAS', price: 1, available: false }, { label: 'VIEJA', price: 2 }] } });
    const { body } = await upload(`sku;nombre;categoria;variante;precio\n${product.sku};NETFLIX NUEVO;streaming;30 DIAS;9000\n${product.sku};NETFLIX NUEVO;streaming;90 DIAS;20000`, admin.cookie);
    expect(body.summary).toMatchObject({ created: 0, updated: 1, newCategories: [] });
    await h.db.importJob.update({ where: { id: body.id }, data: { status: 'QUEUED' } });
    await apply(body.id);
    const saved = (await h.call('GET', `/catalog/products/${product.slug}`)).body;
    expect(saved).toMatchObject({ name: 'NETFLIX NUEVO', description: 'Texto', minPrice: 20000, variants: [{ label: '30 DIAS', price: 9000, available: false }, { label: '90 DIAS', price: 20000, available: true }] });
  });
  it('si falla a mitad no cambia nada, y aplicar dos veces no duplica', async () => {
    const admin = await h.admin();
    const { body } = await upload(`${HEAD}N1;A;NUEVA;;1000;\nN2;B;NUEVA;;2000;`, admin.cookie);
    await h.db.importJob.update({ where: { id: body.id }, data: { status: 'QUEUED' } });
    await h.db.$executeRaw`ALTER TABLE variants ADD CONSTRAINT falla CHECK (price <> 2000)`;
    try { await expect(apply(body.id)).rejects.toThrow(); } finally { await h.db.$executeRaw`ALTER TABLE variants DROP CONSTRAINT falla`; }
    expect([await h.db.product.count(), await h.db.category.count()]).toEqual([0, 0]);
    expect((await Promise.all([apply(body.id), apply(body.id)])).sort()).toEqual([false, true]);
    expect(await h.db.product.count()).toBe(2);
  });
  it('exportar, y volver a subir ese Excel, deja todo igual', async () => {
    const { admin, create } = await h.catalog();
    await create({ name: '=FORMULA()', sku: 'F1', imageUrls: ['https://a.co/1.jpg', 'https://a.co/2.jpg'], description: 'Línea 1\nLínea 2', formUrl: 'https://forms.gle/abc', status: 'DRAFT' });
    const snapshot = () => h.db.product.findMany({ orderBy: { sku: 'asc' }, omit: { updatedAt: true, position: true }, include: { variants: { orderBy: { label: 'asc' } } } });
    const before = await snapshot();
    const file = await h.call('GET', '/admin/imports/export', { cookie: admin.cookie });
    expect(await readSheet(file.raw)).toHaveLength(5);
    const { body } = await h.upload('/admin/imports', admin.cookie, 'productos.xlsx', file.raw);
    expect(body).toMatchObject({ status: 'READY', errors: [], summary: { created: 0, updated: 2 } });
    await h.db.importJob.update({ where: { id: body.id }, data: { status: 'QUEUED' } });
    await apply(body.id);
    expect(await snapshot()).toEqual(before);
  });
  it('borrar un producto mientras se exporta no deja otro por fuera', async () => {
    const { category } = await h.catalog(), name = (i: number) => `P${String(i).padStart(4, '0')}`;
    await h.db.product.deleteMany();
    await h.db.product.createMany({ data: Array.from({ length: 5_003 }, (_, i) => ({ sku: name(i), slug: name(i), name: name(i), searchText: name(i), categoryId: category.id, position: i })) });
    await h.db.$executeRaw`INSERT INTO variants (id, product_id, label, price, position) SELECT gen_random_uuid(), id, 'Único', 1000, 0 FROM products`;
    const seen: string[] = [];
    for await (const rows of h.app.get(CatalogWriteService).exportRows()) {
      seen.push(...(JSON.parse(rows) as string[][]).map((row) => row[0]!));
      if (seen.length === 5_000) await h.db.product.deleteMany({ where: { sku: { in: [name(0), name(1)] } } });
    }
    expect(seen).toEqual(Array.from({ length: 5_003 }, (_, i) => name(i)));
  });
  it('la plantilla que descarga el dueño es válida', async () => {
    const admin = await h.admin();
    const file = await h.call('GET', '/admin/imports/template', { cookie: admin.cookie });
    expect((await h.upload('/admin/imports', admin.cookie, 'p.xlsx', file.raw)).body).toMatchObject({ status: 'READY', summary: { products: 3 } });
  });
  it('rechaza archivos dañados, ajenos o gigantes', async () => {
    const { cookie } = await h.admin();
    expect((await h.upload('/admin/imports', cookie, 'a.exe', 'x')).status).toBe(400);
    expect((await h.upload('/admin/imports', cookie, 'a.xlsx', 'no soy excel')).status).toBe(400);
    // Aunque solo se pase por unos bytes: recortado, le faltarían productos y nadie lo notaría
    for (const extra of [10, 1024 * 1024]) expect((await h.upload('/admin/imports', cookie, 'a.csv', HEAD + 'N1;A;B;;1;\n'.repeat(1) + 'x'.repeat(20 * 1024 * 1024 + extra))).status, String(extra)).toBe(413);
    expect(await h.db.importJob.count()).toBe(0);
  });
  it('un catálogo de 12.000 productos y 36.000 filas entra, sale en Excel y vuelve a entrar igual, sin hacer esperar a nadie', async () => {
    const admin = await h.admin();
    const rows = Array.from({ length: 12_000 }, (_, i) => ['30 DIAS', '60 DIAS', '90 DIAS'].map((v, n) => `P${i};PRODUCTO ${i};LINEA ${i % 9} > SECCION ${i % 60};${v};${1000 * (n + 1)};Texto`)).flat();
    // Como después de vaciar un catálogo: la base tiene anotado que no queda nada, y con eso decide por dónde buscar
    const { id } = await h.db.category.create({ data: { slug: 'x', name: 'X' } });
    await h.db.$executeRaw`INSERT INTO products (id, sku, slug, name, category_id, search_text, updated_at) SELECT gen_random_uuid(), 'v'||i, 'v'||i, 'v', ${id}::uuid, 'v', now() FROM generate_series(1, 3000) i`;
    await h.db.$executeRaw`INSERT INTO variants (id, product_id, label, position) SELECT gen_random_uuid(), id, 'x', 0 FROM products`;
    await h.db.product.deleteMany(); await h.db.category.deleteMany();
    await h.db.$executeRaw`ANALYZE products, variants`;
    let worst = 0, busy = true;
    const visits = (async () => { while (busy) { const t = performance.now(); await h.call('GET', '/health/live'); worst = Math.max(worst, performance.now() - t); await new Promise((r) => setTimeout(r, 5)); } })();
    try {
      const { body } = await upload(HEAD + rows.join('\n'), admin.cookie);
      expect(body).toMatchObject({ status: 'READY', summary: { rows: 36_000, products: 12_000, created: 12_000 } });
      await h.db.importJob.update({ where: { id: body.id }, data: { status: 'QUEUED' } }); await apply(body.id);
      const file = await h.call('GET', '/admin/imports/export', { cookie: admin.cookie });
      expect((await h.upload('/admin/imports', admin.cookie, 'p.xlsx', file.raw)).body).toMatchObject({ status: 'READY', summary: { rows: 36_000, products: 12_000, created: 0, updated: 12_000, newCategories: [] } });
    } finally { busy = false; await visits; }
    expect(worst).toBeLessThan(1_000);
  }, 60_000);
  it('el proceso de tareas retoma al arrancar lo que quedó a medias', async () => {
    const admin = await h.admin();
    const { body } = await upload(`${HEAD}N1;A;NUEVA;;1000;`, admin.cookie);
    await h.db.importJob.update({ where: { id: body.id }, data: { status: 'QUEUED' } });
    const worker = await NestFactory.createApplicationContext(WorkerModule, { logger: false });
    try { await vi.waitFor(async () => expect(await h.db.product.count()).toBe(1), { timeout: 30_000, interval: 50 }); } finally { await worker.close(); }
  }, 60_000);
});
