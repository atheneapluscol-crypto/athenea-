import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { storeLabel, type ImportEdits, type ImportItem, type ImportItems, type ImportItemsQuery } from '@athenea/contracts';
import type { Queue } from 'bullmq';
import type { z } from 'zod';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../platform/prisma.service.js';
import { normalize, pathKey } from '../../platform/text.js';
import { CatalogWriteService, type BulkColumns, type BulkOption, type BulkProduct } from '../catalog/index.js';
import { matchPhotos, wanted } from './photos.js';
import { inThread, type Listing, type Reading } from './sheets.js';

export const IMPORT_QUEUE = 'catalog-import';
const QUEUE_TIMEOUT_MS = 3000;
const asJson = (value: unknown) => value as Prisma.InputJsonValue;
/** La línea que recibe lo de su plantilla, por su dirección: el nombre lo puede cambiar el dueño. */
const STORE = 'tienda';
/** Mientras una carga está por aplicar se puede decidir sobre ella. */
const OPEN = ['READY', 'FAILED'] as const;
type Edits = Record<string, { imageUrls?: string[]; skipped?: boolean; split?: boolean }>;
type Payload = { store?: boolean; products: BulkProduct[]; columns: BulkColumns };

/** El lugar de cada uno es el del archivo por cien, y sus opciones caben en medio: al separarlas quedan ahí mismo. */
const STEP = 100;
/** Los productos de una carga. Al que se le separan las opciones, cada una es un producto con su propio SKU. */
const LINES = Prisma.sql`
  edit AS MATERIALIZED (SELECT e.key AS sku, e.value AS did FROM job, jsonb_each(job.edits) e),
  row AS MATERIALIZED (SELECT t.n * ${STEP}::int AS n, t.x, t.x->>'sku' AS sku FROM job, jsonb_array_elements(job.payload->'products') WITH ORDINALITY t(x, n)),
  line AS MATERIALIZED (
    SELECT r.n, r.x, r.sku, r.x->'variants' AS options, NULL::text AS "from" FROM row r LEFT JOIN edit e ON e.sku = r.sku WHERE NOT coalesce((e.did->>'split')::boolean, false)
    UNION ALL SELECT r.n + o.k - 1, r.x || coalesce(o.v->'own', '{}'), o.v->>'sku', jsonb_build_array(o.v || '{"label":"Único"}'), r.sku FROM row r JOIN edit e ON e.sku = r.sku AND (e.did->>'split')::boolean, jsonb_array_elements(r.x->'variants') WITH ORDINALITY o(v, k))`;
/** Quiénes son los proveedores o las bodegas de una carga, y en cuántos productos están. */
const facet = (field: 'warehouse' | 'supplier') => Prisma.sql`(SELECT coalesce(jsonb_agg(f ORDER BY f.count DESC, f.name), '[]') FROM (SELECT o->>${field} AS name, count(DISTINCT n)::int AS count FROM item, jsonb_array_elements(options) o WHERE NOT skipped AND o->>${field} IS NOT NULL GROUP BY 1) f)`;
/** Lo mismo, al aplicarla. */
const apart = (p: BulkProduct): BulkProduct[] => p.variants.map((v) => ({ ...p, ...v.own, sku: v.sku ?? p.sku, variants: [{ ...v, label: storeLabel(0, 1) }] }));

@Injectable()
export class ImportsService {
  private readonly log = new Logger(ImportsService.name);
  constructor(
    private readonly db: PrismaService,
    private readonly catalog: CatalogWriteService,
    @InjectQueue(IMPORT_QUEUE) private readonly queue: Queue<{ id: string }>,
  ) {}

  /** La línea de la Tienda, donde entra lo de los proveedores. */
  line() { return this.db.category.findFirst({ where: { slug: STORE, parentId: null }, select: { id: true, name: true } }); }

  /** La lista completa que manda el bot, sin guardarla. */
  async readList(file: Buffer, fileName: string) {
    const read = await inThread<Listing | null>({ do: 'list', file, name: fileName, line: (await this.line())?.name });
    if (!read) throw new BadRequestException('No es la plantilla de la Tienda: SKU, CATEGORIA, NOMBRE, BODEGA, PRECIO, NOMBRE BODEGA y PROVEEDOR');
    // Con una fila mala no se sabe si falta un producto o si no se pudo leer
    if (read.errors.length) throw new BadRequestException(`La lista tiene filas que no se entienden. Fila ${read.errors[0]!.row}, ${read.errors[0]!.column}: ${read.errors[0]!.message}`);
    return read;
  }

  /** Lee y valida, sin tocar el catálogo. El dueño revisa el resumen y confirma. */
  async preview(file: Buffer, fileName: string, userId: string) {
    if (!/\.(xlsx|csv)$/i.test(fileName)) throw new BadRequestException('Sube un archivo .xlsx o .csv');
    const line = await this.line();
    const read = await inThread<Reading>({ do: 'read', file, name: fileName, line: line?.name, stocked: await this.catalog.stocked(line?.id) });
    if (read.unreadable) throw new BadRequestException('No se pudo leer el archivo. ¿Está dañado o protegido?');
    const { rows, store, errors, several, same, skus, paths, payload } = read;
    const [updated, { ids: known }] = await Promise.all([this.catalog.countKnown(skus), this.catalog.categoryIndex()]);
    const newCategories = paths.filter((path) => !known.has(pathKey(path))).map((path) => path.join(' > '));
    return this.db.$transaction(async (tx) => {
      const job = await tx.importJob.create({
        data: {
          fileName: fileName.slice(0, 200), createdBy: userId, status: errors.length ? 'INVALID' : 'READY', payload: {}, errors: asJson(errors),
          summary: { rows, store, several, same, products: skus.length, created: skus.length - updated, updated, newCategories: newCategories.slice(0, 100) },
        },
        omit: { payload: true, edits: true },
      });
      // Ya viene en texto: son decenas de MB que este proceso no tiene por qué armar de nuevo
      await tx.$executeRaw`UPDATE import_jobs SET payload = ${payload}::jsonb WHERE id = ${job.id}::uuid`;
      return job;
    }, { timeout: 30_000 });
  }

  /**
   * Lo que trae el archivo, como va a quedar, comparado con lo que hoy hay en el catálogo. Lo arma la base: un archivo grande
   * son decenas de MB que este proceso no tiene por qué abrir para mostrar una pantalla.
   */
  async items(id: string, { q, section, warehouse, supplier, show, after, pageSize }: z.output<typeof ImportItemsQuery>): Promise<ImportItems> {
    await this.get(id);
    const { ids: known, labels } = await this.catalog.categoryIndex();
    const words = normalize(q ?? '').split(' ').filter(Boolean);
    const filters = [
      show === 'skipped' ? Prisma.sql`skipped` : Prisma.sql`NOT skipped`,
      ...(show && show !== 'skipped' ? [{ new: Prisma.sql`before IS NULL`, changed: Prisma.sql`changed`, no_price: Prisma.sql`"noPrice"`, no_image: Prisma.sql`"imageUrls" = '[]'`, options: Prisma.sql`several`, far: Prisma.sql`far`, odd: Prisma.sql`odd` }[show]] : []),
      ...(section ? [Prisma.sql`key = ${section}`] : []), ...(warehouse ? [Prisma.sql`options @> ${JSON.stringify([{ warehouse }])}::jsonb`] : []), ...(supplier ? [Prisma.sql`options @> ${JSON.stringify([{ supplier }])}::jsonb`] : []),
      ...words.map((w) => Prisma.sql`(search LIKE ${`%${w}%`} OR inside LIKE ${`%${w}%`})`),
    ];
    const [found] = await this.db.$queryRaw<{ counts: ImportItems['counts']; sections: { key: string; path: string[]; count: number }[]; warehouses: ImportItems['warehouses']; suppliers: ImportItems['suppliers']; total: number; items: ImportItem[] }[]>`
      WITH job AS (SELECT payload, edits, coalesce((payload->'columns'->>'variants')::boolean, false) AS labelled FROM import_jobs WHERE id = ${id}::uuid),
        ${LINES},
        place AS MATERIALIZED (SELECT key, value AS id FROM jsonb_each_text(${JSON.stringify(Object.fromEntries(known))}::jsonb)),
        item AS MATERIALIZED (
          SELECT l.n, l.sku, l.x->>'name' AS name, l.x->>'description' AS description, l.x->>'key' AS key, l.x->>'search' AS search, l.x->'categoryPath' AS category, l.options, l."from", lower(l.options::text) AS inside, jsonb_array_length(l.options) > 1 AS several, v."maxPrice" > 2 * nullif(v."minPrice", 0) AS far, l.x->'odd' IS NOT NULL AS odd, v."minPrice", v."maxPrice", v."noPrice",
            coalesce(e.did->'imageUrls', nullif(l.x->'imageUrls', '[]'), to_jsonb(p.image_urls), '[]') AS "imageUrls", coalesce((e.did->>'skipped')::boolean, false) AS skipped,
            CASE WHEN p.id IS NOT NULL THEN jsonb_build_object('name', p.name, 'category', p.category_id, 'minPrice', o.lo, 'maxPrice', o.hi) END AS before,
            p.id IS NOT NULL AND (p.name <> l.x->>'name' OR p.category_id::text IS DISTINCT FROM pl.id OR EXISTS (
              SELECT 1 FROM jsonb_array_elements(l.options) f LEFT JOIN variants s ON s.product_id = p.id AND CASE WHEN job.labelled THEN s.label = f->>'label' ELSE coalesce(s.sku, p.sku) = coalesce(f->>'sku', l.sku) END
              WHERE s.id IS NULL OR s.price IS DISTINCT FROM (f->>'price')::int OR s.supplier <> f->>'supplier' OR s.warehouse <> f->>'warehouse')) AS changed
          FROM job CROSS JOIN line l LEFT JOIN edit e ON e.sku = l.sku LEFT JOIN products p ON p.sku = l.sku LEFT JOIN place pl ON pl.key = l.x->>'key'
            CROSS JOIN LATERAL (SELECT min((o->>'price')::int) AS "minPrice", max((o->>'price')::int) AS "maxPrice", bool_or(o->>'price' IS NULL) AS "noPrice" FROM jsonb_array_elements(l.options) o) v
            LEFT JOIN LATERAL (SELECT min(price) AS lo, max(price) AS hi FROM variants WHERE product_id = p.id) o ON true),
        shown AS (SELECT * FROM item WHERE ${Prisma.join(filters, ' AND ')}),
        page AS (SELECT n AS at, * FROM shown WHERE n > ${after} ORDER BY n LIMIT ${pageSize + 1})
      SELECT (SELECT jsonb_build_object('all', count(*) FILTER (WHERE NOT skipped), 'new', count(*) FILTER (WHERE NOT skipped AND before IS NULL), 'changed', count(*) FILTER (WHERE NOT skipped AND changed),
                'no_price', count(*) FILTER (WHERE NOT skipped AND "noPrice"), 'no_image', count(*) FILTER (WHERE NOT skipped AND "imageUrls" = '[]'), 'options', count(*) FILTER (WHERE NOT skipped AND several), 'far', count(*) FILTER (WHERE NOT skipped AND far), 'odd', count(*) FILTER (WHERE NOT skipped AND odd), 'skipped', count(*) FILTER (WHERE skipped)) FROM item) AS counts,
        (SELECT coalesce(jsonb_agg(s ORDER BY s.first), '[]') FROM (SELECT key, (array_agg(category))[1] AS path, count(*)::int AS count, min(n) AS first FROM item WHERE NOT skipped GROUP BY key) s) AS sections,
        ${facet('warehouse')} AS warehouses, ${facet('supplier')} AS suppliers,
        (SELECT count(*)::int FROM shown) AS total,
        (SELECT coalesce(jsonb_agg(to_jsonb(page) - '{n,key,search,inside,several,far,odd}'::text[] ORDER BY n), '[]') FROM page) AS items`;
    const { counts, sections, warehouses, suppliers, total, items } = found!;
    const page = items.slice(0, pageSize);
    return {
      items: page.map((i) => ({ ...i, options: i.options.map(({ own: _, ...o }: BulkOption) => ({ ...o, sku: o.sku ?? null, supplier: o.supplier ?? null, warehouse: o.warehouse ?? null })), before: i.before && { ...i.before, category: labels.get(i.before.category) ?? '' } })), total, next: items.length > pageSize ? page.at(-1)!.at : null,
      counts, warehouses, suppliers, sections: sections.map(({ key, path, count }) => ({ key, path, count, isNew: !known.has(key) })),
    };
  }

  /** Las fotos, lo que se deja por fuera y lo que se separa se guardan aparte de lo que decía el archivo, y se suman al aplicarlo. */
  async edit(id: string, { items }: z.output<typeof ImportEdits>) {
    const changes = JSON.stringify(Object.fromEntries(items.map(({ sku, ...did }) => [sku, did])));
    const done = await this.db.$executeRaw`
      UPDATE import_jobs j SET edits = j.edits || (SELECT jsonb_object_agg(c.key, coalesce(j.edits->c.key, '{}') || c.value) FROM jsonb_each(${changes}::jsonb) c)
      WHERE j.id = ${id}::uuid AND j.status::text = ANY(${[...OPEN]}::text[])`;
    if (!done) { await this.get(id); throw new ConflictException('Esta carga ya se aplicó. Las fotos se cambian en Productos'); }
  }

  /** De qué producto es cada foto, por el nombre de su archivo. Sin `id`, entre los del catálogo. */
  async match(files: string[], id?: string) {
    const { skus, names } = wanted(files);
    if (id) await this.get(id);
    const products = id ? await this.db.$queryRaw<{ sku: string; name: string; skus: string[] }[]>`
      WITH job AS (SELECT payload, edits FROM import_jobs WHERE id = ${id}::uuid), ${LINES},
        p AS (SELECT l.sku, l.x->>'search' AS name, ARRAY(SELECT o->>'sku' FROM jsonb_array_elements(l.options) o WHERE o->>'sku' IS NOT NULL UNION ALL SELECT a FROM jsonb_array_elements(l.options) o, jsonb_array_elements_text(o->'also') a) AS skus FROM line l)
      SELECT * FROM p WHERE upper(sku) = ANY(${skus}::text[]) OR name = ANY(${names}::text[]) OR EXISTS (SELECT 1 FROM unnest(skus) s WHERE upper(s) = ANY(${skus}::text[]))` : await this.catalog.namesOf(skus, names);
    return { found: matchPhotos(files, products) };
  }

  async confirm(id: string) {
    // Cambio condicional: un doble clic solo encola una vez
    const { count } = await this.db.importJob.updateMany({ where: { id, status: { in: [...OPEN] } }, data: { status: 'QUEUED', failure: null } });
    if (!count) {
      await this.get(id);
      throw new ConflictException('Esta carga ya se confirmó o tiene errores');
    }
    try {
      await this.enqueue(id);
    } catch (error) {
      this.log.error(error);
      await this.db.importJob.updateMany({ where: { id, status: 'QUEUED' }, data: { status: 'READY' } });
      throw new ServiceUnavailableException('No se pudo programar la carga. Intenta de nuevo.');
    }
    return this.get(id);
  }

  /**
   * Con Redis caído BullMQ espera sin límite; aquí se corta a los 3 s. Si esa tarea entra más tarde
   * no hace daño: apply() solo actúa sobre cargas QUEUED, y una sola vez.
   */
  private async enqueue(id: string) {
    const adding = this.queue.add('apply', { id }, { attempts: 3, backoff: { type: 'exponential', delay: 1000 }, removeOnComplete: true, removeOnFail: 100 });
    adding.catch(() => undefined);
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Redis no respondió')), QUEUE_TIMEOUT_MS); });
    await Promise.race([adding, timeout]).finally(() => clearTimeout(timer));
  }

  /**
   * Retoma lo confirmado que se quedó sin hacer: la API murió antes de encolarlo, o la base falló hasta para anotar que no se pudo.
   * Si tampoco entra ahora, sigue confirmado y se vuelve a intentar en la próxima. Si ya estaba en la cola no pasa nada: se aplica una sola vez.
   */
  async resumePending() {
    try {
      const pending = await this.db.importJob.findMany({ where: { status: 'QUEUED' }, select: { id: true } });
      for (const { id } of pending) await this.enqueue(id);
    } catch (error) { this.log.error(error); }
  }

  /** Todo o nada: si algo falla, el catálogo queda como estaba. */
  async apply(id: string) {
    const applied = await this.db.$transaction(async (tx) => {
      const [job] = await tx.$queryRaw<{ status: string; payload: Payload; edits: Edits; summary: object }[]>`
        SELECT status::text, payload, edits, summary FROM import_jobs WHERE id = ${id}::uuid FOR UPDATE`;
      if (job?.status !== 'QUEUED') return false;
      const { store = false, columns } = job.payload, edits = new Map(Object.entries(job.edits));
      const all = job.payload.products.flatMap((p) => (edits.get(p.sku)?.split ? apart(p) : [p]));
      const products = all.filter((p) => !edits.get(p.sku)?.skipped).map((p) => ({ ...p, imageUrls: edits.get(p.sku)?.imageUrls ?? p.imageUrls }));
      const updated = await this.catalog.countKnown(products.map((p) => p.sku));
      await this.catalog.applyBulk(tx, products, columns, store);
      // Lo que de verdad se hizo: entre la vista previa y este momento se pudo quitar algo, o crearlo otra persona
      const summary = { ...job.summary, products: products.length, created: products.length - updated, updated, several: store ? products.filter((p) => p.variants.length > 1).length : 0, skipped: all.length - products.length };
      await tx.importJob.update({ where: { id }, data: { status: 'DONE', finishedAt: new Date(), payload: {}, edits: {}, summary } });
      return true;
    }, { timeout: 120_000, maxWait: 10_000 });
    if (applied) await this.catalog.published();
    return applied;
  }

  async fail(id: string, error: Error) {
    this.log.error(`Carga ${id}: ${error.stack}`);
    await this.db.importJob.updateMany({ where: { id, status: 'QUEUED' }, data: { status: 'FAILED', finishedAt: new Date(), failure: 'No se aplicó ningún cambio. Puedes reintentar.' } });
  }

  list() { return this.db.importJob.findMany({ omit: { payload: true, edits: true, errors: true }, orderBy: { createdAt: 'desc' }, take: 50 }); }

  async get(id: string) {
    const job = await this.db.importJob.findUnique({ where: { id }, omit: { payload: true, edits: true } });
    if (!job) throw new NotFoundException('No encontrado');
    return job;
  }

  /** La de la Tienda, tal como la maneja la empresa. Las dos primeras filas son un solo producto, con dos opciones. */
  storeTemplate() {
    return this.sheet([
      ['EJEMPLO-1', 'Aseo', 'Caneca plegable para cocina', 'BOGOTA', 45_000, 'Bodega de ejemplo', 'Proveedor uno'], ['EJEMPLO-2', 'Aseo', 'Caneca plegable para cocina', 'CALI', 42_000, 'Otra bodega', 'Proveedor dos'],
      ['EJEMPLO-3', 'Mascotas', 'Cama térmica para gato', 'Sin bodega', 60_000, 'Sin bodega', 'Proveedor uno'],
    ], ['SKU', 'CATEGORIA', 'NOMBRE', 'BODEGA', 'PRECIO', 'NOMBRE BODEGA', 'PROVEEDOR']);
  }

  template() {
    return this.sheet([
      ['NETFLIX-PANTALLA', 'NETFLIX PANTALLA', 'SERVICIOS DIGITALES > STREAMING', 'Descripción del producto', 'DURACIÓN', '30 DIAS', 15000, 'https://ejemplo.com/imagen.jpg', 'activo'],
      ['NETFLIX-PANTALLA', 'NETFLIX PANTALLA', 'SERVICIOS DIGITALES > STREAMING', 'Descripción del producto', 'DURACIÓN', '60 DIAS', 29000, 'https://ejemplo.com/imagen.jpg', 'activo'],
      ['HOTELES', 'HOTELES Y ALOJAMIENTO', 'VIAJES Y TURISMO', 'Sin precio aparece como "Consultar"', null, null, null, null, 'activo'],
      ['INTERNET-900', 'INTERNET 900 MB + PLAN MÓVIL', 'TELECOMUNICACIONES > ETB', 'Se registra por formulario', null, null, 94900, null, 'activo', 'https://docs.google.com/forms/d/e/ejemplo/viewform'],
    ]);
  }

  /** Mismo formato que la plantilla: exportar, editar en Excel y volver a subir. */
  export() { return this.sheet(() => this.catalog.exportRows()); }

  private async sheet(rows: unknown[][] | (() => AsyncIterable<string>), headers?: string[]) {
    return Buffer.from(await inThread<Uint8Array>({ do: 'write', headers }, Array.isArray(rows) ? async function* () { yield JSON.stringify(rows); } : rows));
  }
}
