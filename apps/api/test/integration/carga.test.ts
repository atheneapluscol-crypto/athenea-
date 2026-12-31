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
  describe('la plantilla de la Tienda', () => {
    const STORE = 'SKU;CATEGORIA;NOMBRE;BODEGA;PRECIO\n', FILE = `${STORE}AT01;Aseo;combo caneca x6;BOGOTA;103000\nAT02;Aseo;Trapero;Sin bodega;20000\nAT03;Mascotas;Cama gato;BOGOTA;58000\nAT04;Mascotas;¡Únete a la comunidad!;BOGOTA;\nAT05;Aseo;trapero;BOGOTA;21000`;
    const open = async () => {
      const admin = await h.admin(), line = await h.db.category.create({ data: { slug: 'tienda', name: 'TIENDA' } });
      const aseo = await h.db.category.create({ data: { slug: 'aseo', name: 'ASEO', parentId: line.id, position: 3 } });
      const send = async (csv = FILE) => (await upload(csv, admin.cookie)).body;
      const see = async (id: string, query = '') => (await h.call('GET', `/admin/imports/${id}/products?${query}`, admin)).body;
      const edit = (id: string, items: object[]) => h.call('PUT', `/admin/imports/${id}/products`, { ...admin, body: { items } });
      const run = async (id: string) => { await h.db.importJob.update({ where: { id }, data: { status: 'QUEUED' } }); await apply(id); };
      return { admin, line, aseo, send, see, edit, run };
    };
    const skus = ({ items }: { items: { sku: string }[] }) => items.map((i) => i.sku);

    it('muestra cada producto antes de aplicar, con sus secciones y lo que le falta', async () => {
      const { send, see } = await open(), job = await send();
      expect(job).toMatchObject({ status: 'READY', summary: { store: true, rows: 5, products: 4, several: 1, same: 0, created: 4, newCategories: ['TIENDA > MASCOTAS'] } });
      const all = await see(job.id);
      expect(all).toMatchObject({ total: 4, counts: { all: 4, new: 4, changed: 0, no_price: 1, no_image: 4, options: 1, far: 0, odd: 0, skipped: 0 }, warehouses: [{ name: 'BOGOTA', count: 4 }, { name: 'Sin bodega', count: 1 }], suppliers: [],
        sections: [{ path: ['TIENDA', 'ASEO'], count: 2, isNew: false }, { path: ['TIENDA', 'MASCOTAS'], count: 2, isNew: true }] });
      expect(all.items[0]).toEqual({ at: 100, sku: 'AT01', name: 'combo caneca x6', description: null, category: ['TIENDA', 'ASEO'], options: [{ label: 'Único', sku: 'AT01', price: 103_000, supplier: null, warehouse: 'BOGOTA' }], minPrice: 103_000, maxPrice: 103_000, imageUrls: [], before: null, changed: false, noPrice: false, skipped: false, from: null });
      const half = await see(job.id, 'after=100&pageSize=2');
      expect([skus(half), half.next, all.next]).toEqual([['AT02', 'AT03'], 300, null]);
      expect(skus(await see(job.id, `section=${encodeURIComponent(all.sections[1].key)}`))).toEqual(['AT03', 'AT04']);
      expect(skus(await see(job.id, 'show=no_price'))).toEqual(['AT04']);
      expect(skus(await see(job.id, 'show=options'))).toEqual(['AT02']);
      expect(skus(await see(job.id, 'warehouse=Sin%20bodega'))).toEqual(['AT02']);
      expect(skus(await see(job.id, 'q=CANECA'))).toEqual(['AT01']);
      expect(skus(await see(job.id, 'q=at03'))).toEqual(['AT03']);
      expect(skus(await see(job.id, 'q=at05'))).toEqual(['AT02']);
      expect(await h.db.product.count()).toBe(0);
    });

    it('la foto y lo que se quita se deciden antes; el SKU y la bodega no salen en la página', async () => {
      const { admin, send, see, edit, run, line } = await open(), job = await send();
      expect((await edit(job.id, [{ sku: 'AT01', imageUrls: ['https://a.co/1.jpg'] }, { sku: 'AT04', skipped: true }])).status).toBe(204);
      expect((await edit(job.id, [{ sku: 'AT01', skipped: false }])).status).toBe(204);
      const after = await see(job.id);
      expect(after).toMatchObject({ total: 3, counts: { all: 3, no_image: 2, no_price: 0, skipped: 1 } });
      expect(after.items[0].imageUrls).toEqual(['https://a.co/1.jpg']);
      expect(skus(await see(job.id, 'show=skipped'))).toEqual(['AT04']);
      expect((await h.call('POST', `/admin/imports/${job.id}/photos`, { ...admin, body: { names: ['at03 (2).jpg', 'Combo caneca x6.png', 'NADA.jpg', 'AT05.jpg'] } })).body).toEqual({ found: [{ sku: 'AT03', at: 2 }, { sku: 'AT01', at: 0 }, null, { sku: 'AT02', at: 0 }] });
      await run(job.id);
      expect((await h.call('GET', `/admin/imports/${job.id}`, admin)).body).toMatchObject({ status: 'DONE', summary: { products: 3, created: 3, updated: 0, skipped: 1 } });
      expect((await edit(job.id, [{ sku: 'AT01', skipped: true }])).status).toBe(409);
      const page = await h.call('GET', '/catalog/products?category=tienda');
      expect(page.body.items.map((p: { name: string }) => p.name)).toEqual(['combo caneca x6', 'Trapero', 'Cama gato']);
      const one = await h.call('GET', `/catalog/products/${page.body.items[0].slug}`);
      expect(one.body).toMatchObject({ imageUrl: 'https://a.co/1.jpg', minPrice: 103_000, category: { slug: 'aseo' } });
      for (const shown of [page, one]) expect(JSON.stringify(shown.body)).not.toMatch(/AT0\d|BOGOTA|sku|warehouse|bodega/i);
      expect((await h.call('GET', '/catalog/products?q=at01')).body.total).toBe(0);
      expect((await h.call('GET', '/admin/catalog/products?q=at01', admin)).body.items).toMatchObject([{ sku: 'AT01' }]);
      expect(await h.db.category.findMany({ where: { parentId: line.id }, orderBy: { position: 'asc' }, select: { name: true, slug: true, position: true } })).toEqual([{ name: 'ASEO', slug: 'aseo', position: 3 }, { name: 'MASCOTAS', slug: 'mascotas', position: 4 }]);
    });

    it('volver a subirla actualiza los precios y conserva fotos, opciones, lugar y lo de las demás líneas', async () => {
      const { admin, send, see, run } = await open();
      await run((await send()).id);
      const [first] = await h.db.product.findMany({ where: { sku: 'AT01' } }), at = await h.db.product.findMany({ orderBy: { sku: 'asc' }, select: { sku: true, position: true } });
      expect((await h.call('PUT', '/admin/catalog/photos', { ...admin, body: { items: [{ sku: 'AT01', imageUrls: ['https://a.co/1.jpg'] }, { sku: 'NO', imageUrls: ['https://a.co/2.jpg'] }] } })).body).toEqual({ updated: 1 });
      expect((await h.call('PUT', '/admin/catalog/photos', { ...admin, body: { items: [{ sku: 'AT01', imageUrls: ['https://a.co/0.jpg', 'https://a.co/1.jpg'] }] } })).body).toEqual({ updated: 1 });
      expect((await h.call('POST', '/admin/imports/photos', { ...admin, body: { names: ['AT01.jpg', 'AT99.jpg'] } })).body).toEqual({ found: [{ sku: 'AT01', at: 0 }, null] });
      await h.db.variant.create({ data: { productId: first!.id, label: 'Azul', price: 103_000, position: 1 } });
      // La misma plantilla, con la columna de la foto vacía, un precio nuevo y un producto más
      const again = await send('SKU;CATEGORIA;NOMBRE;BODEGA;PRECIO;IMAGEN\nAT06;Aseo;Nuevo;CALI;9000;\nAT01;Aseo;combo caneca x6;BOGOTA;99000;\nAT02;Aseo;Trapero;Sin bodega;20000;'), seen = await see(again.id);
      expect(seen).toMatchObject({ counts: { all: 3, new: 1, changed: 1, no_image: 2 } });
      expect(seen.items[1]).toMatchObject({ sku: 'AT01', changed: true, imageUrls: ['https://a.co/0.jpg', 'https://a.co/1.jpg'], before: { name: 'combo caneca x6', category: 'TIENDA > ASEO', minPrice: 103_000 } });
      expect(skus(await see(again.id, 'show=changed'))).toEqual(['AT01']);
      await run(again.id);
      const saved = await h.db.product.findMany({ orderBy: { sku: 'asc' }, include: { variants: { orderBy: { position: 'asc' } } } });
      expect(saved[0]).toMatchObject({ sku: 'AT01', imageUrls: ['https://a.co/0.jpg', 'https://a.co/1.jpg'], minPrice: 99_000, variants: [{ label: 'Opción 1', price: 99_000 }, { label: 'Azul', price: 99_000 }] });
      expect(saved.map(({ sku, position }) => ({ sku, position }))).toEqual([...at, { sku: 'AT06', position: 4 }]);
    });

    describe('con proveedores', () => {
      const FULL = 'SKU;CATEGORIA;NOMBRE;BODEGA;PRECIO;NOMBRE BODEGA;PROVEEDOR\n';
      const LIST = `${FULL}P1;Hogar;Kit de tornillos;BOGOTA;171000;Norte;Proveedor Uno\nP2;Aseo;kit de tornillos;CALI;48000;Sur;Proveedor Dos\nP3;Aseo;Envío prioritario;BOGOTA;10000;Norte;Proveedor Uno\nP4;Aseo;Kit de tornillos;BOGOTA;171000;Norte;Proveedor Uno`;
      const options = async (sku: string) => (await h.db.variant.findMany({ where: { product: { sku } }, orderBy: { position: 'asc' } })).map((v) => [v.label, v.price, v.sku, v.supplier, v.warehouse]);

      it('en la página son Opción 1 y Opción 2 con su precio; quién las ofrece solo lo ve el panel, hasta en la consulta', async () => {
        const { admin, send, see, run } = await open(), job = await send(LIST), all = await see(job.id);
        expect(job.summary).toMatchObject({ rows: 4, products: 2, several: 1, same: 1 });
        expect(all).toMatchObject({ counts: { all: 2, options: 1, far: 1, odd: 1 }, suppliers: [{ name: 'Proveedor Uno', count: 2 }, { name: 'Proveedor Dos', count: 1 }] });
        expect(all.items[0]).toMatchObject({ sku: 'P1', minPrice: 48_000, maxPrice: 171_000, options: [{ label: 'Opción 1', sku: 'P2', price: 48_000, supplier: 'Proveedor Dos', warehouse: 'Sur · CALI' }, { label: 'Opción 2', sku: 'P1', also: ['P4'] }] });
        expect([skus(await see(job.id, 'show=odd')), skus(await see(job.id, 'show=far')), skus(await see(job.id, 'supplier=Proveedor%20Dos')), skus(await see(job.id, 'q=p4'))]).toEqual([['P3'], ['P1'], ['P1'], ['P1']]);
        await run(job.id);
        const page = await h.call('GET', '/catalog/products?q=tornillos'), one = await h.call('GET', `/catalog/products/${page.body.items[0].slug}`);
        expect(page.body).toMatchObject({ total: 1, items: [{ options: ['Opción 1', 'Opción 2'], minPrice: 48_000, maxPrice: 171_000 }] });
        expect(one.body.variants).toMatchObject([{ label: 'Opción 1', price: 48_000 }, { label: 'Opción 2', price: 171_000 }]);
        const sent = await h.call('POST', '/orders', { body: { idempotencyKey: crypto.randomUUID(), items: [{ variantId: one.body.variants[0].id, quantity: 1 }] } });
        expect(sent.body.message).toContain('Opción 1');
        for (const shown of [page, one, sent]) expect(JSON.stringify(shown.body)).not.toMatch(/Proveedor|P[1-4]\b|Sur|CALI|sku|supplier|warehouse|source/);
        for (const q of ['proveedor', 'p2', 'cali']) expect((await h.call('GET', `/catalog/products?q=${q}`)).body.total, q).toBe(0);
        expect((await h.call('GET', '/admin/orders', admin)).body.items[0].items).toMatchObject([{ variantLabel: 'Opción 1', source: 'P2 · Proveedor Dos · Sur · CALI' }]);
        for (const q of ['p2', 'proveedor dos', 'cali']) expect(skus((await h.call('GET', `/admin/catalog/products?q=${encodeURIComponent(q)}`, admin)).body), q).toEqual(['P1']);
      });

      it('si no eran el mismo producto se separan, y así siguen en la próxima lista', async () => {
        const { admin, send, see, edit, run } = await open(), job = await send(LIST);
        await edit(job.id, [{ sku: 'P1', split: true }, { sku: 'P2', imageUrls: ['https://a.co/2.jpg'] }]);
        const apart = await see(job.id);
        expect(apart.items).toMatchObject([{ sku: 'P2', from: 'P1', maxPrice: 48_000, imageUrls: ['https://a.co/2.jpg'] }, { sku: 'P1', from: 'P1', minPrice: 171_000, imageUrls: [] }, { sku: 'P3', from: null }]);
        expect((await h.call('POST', `/admin/imports/${job.id}/photos`, { ...admin, body: { names: ['P1.jpg', 'P2.jpg', 'P4.jpg'] } })).body.found).toMatchObject([{ sku: 'P1' }, { sku: 'P2' }, { sku: 'P1' }]);
        await edit(job.id, [{ sku: 'P1', split: false }]);
        expect(skus(await see(job.id))).toEqual(['P1', 'P3']);
        await edit(job.id, [{ sku: 'P1', split: true }]);
        await run(job.id);
        expect(await h.db.product.count()).toBe(3);
        const again = await send(`${LIST}\nP5;Hogar;Kit de tornillos;CALI;1000;Sur;Proveedor Tres`);
        expect((await see(again.id)).items).toMatchObject([{ sku: 'P1', changed: true, options: [{ sku: 'P5' }, { sku: 'P1' }] }, { sku: 'P2', changed: false }, { sku: 'P3', changed: false }]);
      });

      it('la lista de un solo proveedor no toca lo de los demás, y cada opción sigue siendo la misma', async () => {
        const { send, see, run } = await open();
        await run((await send(LIST)).id);
        await h.db.variant.updateMany({ where: { sku: 'P2' }, data: { available: false } });
        const same = await send(LIST);
        expect((await see(same.id)).counts).toMatchObject({ all: 2, new: 0, changed: 0 });
        const next = await send(`${FULL}P6;Hogar;Kit de tornillos;CALI;30000;Sur;Proveedor Tres\nP1;Hogar;Kit de tornillos;BOGOTA;20000;Norte;Proveedor Uno`);
        expect((await see(next.id)).items).toMatchObject([{ sku: 'P1', changed: true, before: { minPrice: 48_000 } }]);
        await run(next.id);
        expect(await options('P1')).toEqual([['Opción 1', 48_000, 'P2', 'Proveedor Dos', 'Sur · CALI'], ['Opción 2', 20_000, null, 'Proveedor Uno', 'Norte · BOGOTA'], ['Opción 3', 30_000, 'P6', 'Proveedor Tres', 'Sur · CALI']]);
        // Está agotada: sigue agotada, y su precio no es el «desde»
        expect(await h.db.product.findUnique({ where: { sku: 'P1' }, select: { minPrice: true, variantCount: true } })).toEqual({ minPrice: 20_000, variantCount: 3 });
      });

      it('una opción que pasa a llamarse como otro producto se va con él; el que se queda sin ninguna se archiva', async () => {
        const { send, run } = await open();
        await run((await send(`${FULL}A;Hogar;Silla;CALI;10;Sur;Uno\nB;Hogar;Silla;CALI;20;Sur;Dos\nC;Hogar;Mesa;CALI;30;Sur;Uno`)).id);
        await run((await send(`${FULL}B;Hogar;Mesa grande;CALI;20;Sur;Dos`)).id);
        expect([await options('A'), await options('B')]).toEqual([[['Único', 10, null, 'Uno', 'Sur · CALI']], [['Único', 20, null, 'Dos', 'Sur · CALI']]]);
        expect(await h.db.product.count({ where: { status: 'ACTIVE' } })).toBe(3);
      });

      it('una lista de miles que ya está se revisa sin esperar', async () => {
        const { send, see, run } = await open(), list = FULL + Array.from({ length: 6000 }, (_, i) => `M${i};Hogar;Producto de la lista número ${i % 5000};CALI;${1000 + i};Bodega de prueba ${i % 40};Proveedor ${i % 25}`).join('\n');
        await run((await send(list)).id);
        const again = await send(list), from = performance.now(), { counts } = await see(again.id);
        expect(counts).toMatchObject({ all: 5000, new: 0, changed: 0, options: 1000 });
        expect(performance.now() - from).toBeLessThan(2500);
      });

      it('el catálogo se exporta con todo eso, y al volver a subirlo queda igual', async () => {
        const { admin, send, run } = await open();
        await run((await send(LIST)).id);
        const before = await options('P1'), file = await h.call('GET', '/admin/imports/export', admin);
        const back = (await h.upload('/admin/imports', admin.cookie, 'p.xlsx', file.raw)).body;
        expect(back).toMatchObject({ status: 'READY', summary: { store: false, products: 2, updated: 2 } });
        await run(back.id);
        expect(await options('P1')).toEqual(before);
      });
    });

    it('su plantilla, tal como se descarga, se puede subir', async () => {
      const { admin } = await open(), file = await h.call('GET', '/admin/imports/template/tienda', admin);
      expect((await readSheet(file.raw))[0]).toEqual(['SKU', 'CATEGORIA', 'NOMBRE', 'BODEGA', 'PRECIO', 'NOMBRE BODEGA', 'PROVEEDOR']);
      expect((await h.upload('/admin/imports', admin.cookie, 'p.xlsx', file.raw)).body).toMatchObject({ status: 'READY', summary: { store: true, rows: 3, products: 2, several: 1 } });
    });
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
