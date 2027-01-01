import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { catalogTag, storeLabel, type AdminProductQuery, type BulkProductPatch, type CategoryInput, type CategoryOrder, type ProductInput, type ProductSave } from '@athenea/contracts';
import type { z } from 'zod';
import { Prisma } from '../../generated/prisma/client.js';
import { CacheService } from '../../platform/cache.service.js';
import { PrismaService, type Tx } from '../../platform/prisma.service.js';
import { normalize, pathKey, sha256, slugify } from '../../platform/text.js';
import { ORDER_BY, searchWords, wordWhere } from './catalog.service.js';
import { mergeOptions, numbered, type BulkOption, type SavedOption } from './options.js';
import { createsCycle } from './tree.js';

export interface BulkProduct {
  sku: string; name: string; categoryPath: string[]; description: string | null; optionName: string | null; formUrl: string | null;
  imageUrls: string[]; status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED'; variants: BulkOption[];
}
/** Columnas opcionales presentes en el archivo. Si una falta, se conserva lo que ya tenía el producto. Las que son `?` no venían en las cargas de antes. */
export type BulkColumns = Record<'description' | 'optionName' | 'formUrl' | 'status', boolean> & { variants?: boolean; warehouse?: boolean; supplier?: boolean; optionSku?: boolean };

/** Lo que se le hace a la opción de un SKU: cambiarle datos, quitarla (`null`), o devolverla completa si ya no estaba. */
export interface OptionEdit { productId: string; sku: string; set: Partial<SavedOption> | null }

const CHUNK = 1000, EXPORT_CHUNK = 5000;
/** Lo que se rehace en la web: solo el árbol, que va en todas las listas; o todo. */
const TREE = { tags: [catalogTag.tree] }, EVERYTHING = {};
type OnSale = { slug: string; categoryId: string };
/** Solo lo publicado se ve en la web: editar borradores no obliga a rehacer nada. */
const onSale = (tx: Tx, ids: string[]): Promise<OnSale[]> => tx.product.findMany({ where: { id: { in: ids }, status: 'ACTIVE' }, select: { slug: true, categoryId: true } });
/** Los cambios del catálogo van de a uno. A la vez podrían formar un ciclo de categorías que ninguno ve, o esperarse el uno al otro sin fin. */
const takeTurn = (tx: Tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(4201)`;
/** El sufijo sale del SKU: es estable y distingue productos con el mismo nombre. */
export const productSlug = (name: string, sku: string) => `${slugify(name)}-${sha256(sku).slice(0, 6)}`;
/** Con lo que se busca en la página: el SKU es interno y no va. */
const searchText = (name: string) => normalize(name);
/** En el panel se busca también por SKU, proveedor y bodega: por como empieza cada palabra, o por cualquier pedazo que lleve un número. */
const panelWhere = (q?: string): Prisma.ProductWhereInput => ({
  AND: searchWords(q ?? '').map((word) => ({ OR: [wordWhere(word), { internalText: { contains: /\d/.test(word) ? word : ` ${word}` } }] })),
});

@Injectable()
export class CatalogWriteService {
  constructor(private readonly db: PrismaService, private readonly cache: CacheService) {}

  // ---- Productos ----
  /** `counts` alimenta las pestañas del panel con los mismos filtros que la lista. */
  async list({ q, category, status, issue, sort, page, pageSize }: z.output<typeof AdminProductQuery>) {
    const base: Prisma.ProductWhereInput = {
      AND: [panelWhere(q), issue === 'no_review' ? { reviewedAt: null, status: { not: 'ARCHIVED' } } : {}],
      ...(category ? { categoryId: { in: await this.branchIds(category) } } : {}),
      ...(issue === 'no_price' ? { variants: { some: { price: null } } } : {}),
      ...(issue === 'no_image' ? { imageUrls: { isEmpty: true } } : {}),
    };
    const [items, groups] = await Promise.all([
      this.db.product.findMany({
        where: { ...base, status }, orderBy: ORDER_BY[sort], skip: (page - 1) * pageSize, take: pageSize,
        omit: { searchText: true, internalText: true, description: true }, include: { category: { select: { id: true, name: true } } },
      }),
      this.db.product.groupBy({ by: ['status'], where: base, _count: true }),
    ]);
    const counts = { DRAFT: 0, ACTIVE: 0, ARCHIVED: 0, ...Object.fromEntries(groups.map((g) => [g.status, g._count])) };
    const total = status ? counts[status] : counts.DRAFT + counts.ACTIVE + counts.ARCHIVED;
    return { items, total, page, pageSize, counts };
  }

  private async branchIds(slug: string) {
    const byParent = Map.groupBy(await this.db.category.findMany({ select: { id: true, slug: true, parentId: true } }), (c) => c.parentId);
    const below = (id: string): string[] => [id, ...(byParent.get(id) ?? []).flatMap((c) => below(c.id))];
    return [...byParent.values()].flat().filter((c) => c.slug === slug).flatMap((c) => below(c.id));
  }

  get(id: string) {
    return this.db.product.findUniqueOrThrow({ where: { id }, omit: { searchText: true, internalText: true }, include: { variants: { orderBy: { position: 'asc' } } } });
  }

  async create(input: z.output<typeof ProductInput>, by: string) {
    const { variants, ...data } = input;
    const sku = input.sku ?? slugify(input.name).toUpperCase();
    const ids: string[] = [];
    await this.write(ids, async (tx) => {
      const { id } = await tx.product.create({ data: { ...data, sku, slug: productSlug(input.name, sku), searchText: searchText(input.name), updatedBy: by }, select: { id: true } });
      ids.push(id);
      await this.setVariants(tx, ids, variants.map((v, position) => ({ ...v, position, product_id: id })));
    });
    return this.get(ids[0]!);
  }

  async update(id: string, input: z.output<typeof ProductSave>, by: string) {
    const { variants, sku: newSku, seen, reviewed, ...data } = input;
    await this.write([id], async (tx) => {
      const current = await tx.product.findUniqueOrThrow({ where: { id }, select: { sku: true, updatedAt: true, updatedBy: true } });
      // Los cambios van de a uno (takeTurn): entre esta pregunta y el guardado no se cuela nadie
      if (seen && current.updatedAt.getTime() !== Date.parse(seen)) throw new ConflictException(`${current.updatedBy ?? 'Alguien'} guardó este producto mientras lo editabas`);
      const sku = newSku ?? current.sku;
      // El slug no cambia: los enlaces compartidos por WhatsApp y Google siguen sirviendo
      await tx.product.update({ where: { id }, data: { ...data, sku, searchText: searchText(data.name), updatedBy: by, ...(reviewed ? { reviewedAt: new Date(), reviewedBy: by } : {}) } });
      await this.setVariants(tx, [id], variants.map((v, position) => ({ ...v, position, product_id: id })));
    });
    return this.get(id);
  }

  /** No es un cambio del producto: ni la página se rehace, ni a quien lo está editando le llega como un cambio. */
  async review(id: string, reviewed: boolean, by: string) {
    const done = await this.db.$executeRaw`UPDATE products SET reviewed_at = ${reviewed ? new Date() : null}, reviewed_by = ${reviewed ? by : null} WHERE id = ${id}::uuid`;
    if (!done) throw new NotFoundException('No encontrado');
    return this.get(id);
  }

  async remove(id: string) { await this.write([id], (tx) => tx.product.delete({ where: { id } })); }

  async patchMany({ ids, status, categoryId, priceChangePercent }: z.output<typeof BulkProductPatch>, by: string) {
    return this.write(ids, async (tx) => {
      const { count } = await tx.product.updateMany({ where: { id: { in: ids } }, data: { status, categoryId, updatedAt: new Date(), updatedBy: by } });
      if (priceChangePercent) {
        const factor = 1 + priceChangePercent / 100;
        await tx.$executeRaw`
          UPDATE variants SET price = LEAST(100000000, round(price * ${factor}::numeric / 100) * 100)::int
          WHERE price IS NOT NULL AND product_id = ANY(${ids}::uuid[])`;
        await this.refreshDerived(tx, ids);
      }
      return { updated: count };
    });
  }

  // ---- Categorías ----
  /** `published` es lo que cuenta la página: una categoría sin nada publicado no se muestra. */
  async listCategories() {
    const [categories, published] = await Promise.all([
      this.db.category.findMany({ orderBy: [{ position: 'asc' }, { name: 'asc' }], include: { _count: { select: { products: true } } } }),
      this.db.product.groupBy({ by: ['categoryId'], where: { status: 'ACTIVE' }, _count: true }),
    ]);
    const counts = new Map(published.map((p) => [p.categoryId, p._count]));
    return categories.map((c) => ({ ...c, published: counts.get(c.id) ?? 0 }));
  }

  createCategory({ slug, ...data }: z.output<typeof CategoryInput>) {
    return this.write(TREE, async (tx) => {
      // "Hogar" puede existir en dos líneas: la segunda dirección lleva también el nombre de la suya
      const own = slug ?? slugify(data.name);
      const taken = !slug && data.parentId ? await tx.category.findUnique({ where: { slug: own }, select: { id: true } }) : null;
      const parent = taken ? await tx.category.findUnique({ where: { id: data.parentId! }, select: { name: true } }) : null;
      return tx.category.create({ data: { ...data, slug: parent ? slugify(`${parent.name} ${data.name}`, 150) : own } });
    });
  }

  /** Todo o nada: ordenar o mudar varias nunca deja el árbol a medias. */
  async orderCategories({ parentId, ids }: z.output<typeof CategoryOrder>) {
    const pages: { tags?: string[] } = { ...TREE };
    await this.write(pages, async (tx) => {
      const parents = new Map((await tx.category.findMany({ select: { id: true, parentId: true } })).map((c) => [c.id, c.parentId]));
      if (ids.some((id) => !parents.has(id)) || (parentId && !parents.has(parentId))) throw new NotFoundException('Una de las categorías ya no existe');
      if (ids.some((id) => createsCycle(parents, id, parentId))) throw new BadRequestException('Una categoría no puede quedar dentro de sí misma');
      // Una que se muda puede entrar en una oculta, o salir de ella: cambian también las fichas y las listas de toda su rama
      if (ids.some((id) => parents.get(id) !== parentId)) pages.tags = undefined;
      await tx.$executeRaw`
        UPDATE categories c SET parent_id = ${parentId}::uuid, position = o.at - 1
        FROM unnest(${ids}::uuid[]) WITH ORDINALITY o(id, at) WHERE c.id = o.id`;
    });
  }

  updateCategory(id: string, { slug, ...data }: z.output<typeof CategoryInput>) {
    return this.write(EVERYTHING, async (tx) => {
      const all = await tx.category.findMany({ select: { id: true, parentId: true } });
      if (createsCycle(new Map(all.map((c) => [c.id, c.parentId])), id, data.parentId)) {
        throw new BadRequestException('Una categoría no puede quedar dentro de sí misma');
      }
      return tx.category.update({ where: { id }, data: { ...data, slug } });
    });
  }

  async removeCategory(id: string) {
    const used = await this.db.category.findUnique({ where: { id }, select: { _count: { select: { products: true, children: true } } } });
    if (!used) throw new NotFoundException('No encontrado');
    if (used._count.products || used._count.children) throw new ConflictException('Mueve primero sus productos y subcategorías');
    await this.write(TREE, (tx) => tx.category.delete({ where: { id } }));
  }

  // ---- Carga masiva ----
  /**
   * Quien llama abre la transacción y, tras confirmarla, llama a published().
   * `append`: el archivo es solo una parte del catálogo. Lo nuevo va después de lo que hay, y lo que ya estaba no cambia de lugar.
   */
  async applyBulk(tx: Tx, products: BulkProduct[], columns: BulkColumns, append = false) {
    await takeTurn(tx);
    // Hasta que se vuelvan a contar, la base cree que las tablas miden lo de antes, y en un catálogo que crece de golpe buscaría de uno en uno:
    // 18 s en lo que toma 20 ms. Se cuentan cada vez que se duplica lo guardado, y al final para los que siguen
    const count = () => tx.$executeRaw`ANALYZE categories, products, variants`;
    let next = 0;
    const start = append ? ((await tx.product.aggregate({ _max: { position: true } }))._max.position ?? -1) + 1 : 0;
    const mentioned = columns.variants === false ? new Set(products.flatMap((p) => p.variants.flatMap((v) => [v.sku ?? p.sku, ...(v.also ?? [])]))) : undefined;
    if (mentioned) await this.release(tx, products, [...mentioned]);
    const categoryIds = await this.ensureCategories(tx, products.map((p) => p.categoryPath));
    for (let i = 0; i < products.length; i += CHUNK) {
      const chunk = products.slice(i, i + CHUNK);
      const rows = chunk.map((p, n) => ({
        sku: p.sku, slug: productSlug(p.name, p.sku), name: p.name, description: p.description, image_urls: p.imageUrls,
        category_id: categoryIds.get(pathKey(p.categoryPath)), option_name: p.optionName, form_url: p.formUrl, status: p.status, position: start + i + n,
        search_text: searchText(p.name),
      }));
      const saved = await tx.$queryRaw<{ id: string; sku: string }[]>`
        INSERT INTO products AS p (id, sku, slug, name, description, image_urls, category_id, option_name, form_url, status, position, search_text, updated_at)
        SELECT gen_random_uuid(), x.sku, x.slug, x.name, x.description,
               ARRAY(SELECT jsonb_array_elements_text(x.image_urls)), x.category_id, x.option_name, x.form_url, x.status::"ProductStatus", x.position, x.search_text, now()
        FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS x(
          sku text, slug text, name text, description text, image_urls jsonb, category_id uuid, option_name text, form_url text, status text, position int, search_text text)
        ON CONFLICT (sku) DO UPDATE SET
          name = EXCLUDED.name, category_id = EXCLUDED.category_id, search_text = EXCLUDED.search_text, position = CASE WHEN ${append} THEN p.position ELSE EXCLUDED.position END, updated_at = now(),
          description = CASE WHEN ${columns.description} THEN EXCLUDED.description ELSE p.description END,
          option_name = CASE WHEN ${columns.optionName} THEN EXCLUDED.option_name ELSE p.option_name END,
          form_url = CASE WHEN ${columns.formUrl} THEN EXCLUDED.form_url ELSE p.form_url END,
          -- Una casilla vacía no borra las fotos que ya se le habían puesto
          image_urls = CASE WHEN EXCLUDED.image_urls <> '{}' THEN EXCLUDED.image_urls ELSE p.image_urls END,
          status = CASE WHEN ${columns.status} THEN EXCLUDED.status ELSE p.status END
        RETURNING id, sku`;
      if (i >= next) { await count(); next = 2 * i + CHUNK; }
      const idBySku = new Map(saved.map((r) => [r.sku, r.id]));
      if (!mentioned) {
        await this.setVariants(tx, [...idBySku.values()], chunk.flatMap((p) => p.variants.map((v, position) => ({ ...v, position, product_id: idBySku.get(p.sku)! }))), { sku: columns.optionSku, supplier: columns.supplier, warehouse: columns.warehouse });
        continue;
      }
      const before = Map.groupBy(await tx.variant.findMany({ where: { productId: { in: [...idBySku.values()] } }, orderBy: { position: 'asc' } }), (v) => v.productId);
      await this.setVariants(tx, [...idBySku.values()], chunk.flatMap((p) => { const id = idBySku.get(p.sku)!; return mergeOptions(p.sku, before.get(id) ?? [], p.variants, mentioned).map((v, position) => ({ ...v, position, product_id: id })); }));
    }
    await count();
  }

  // ---- Lo que el asistente pone al día, una vez aprobado ----
  /** Dónde está hoy la opción de cada SKU. */
  async optionsOf(tx: Tx, skus: string[]) {
    const rows = await tx.$queryRaw<(SavedOption & { sku: string; productId: string; product: string; status: string; alone: boolean })[]>`
      SELECT coalesce(v.sku, p.sku) AS sku, v.label, v.price, v.available, v.supplier, v.warehouse, p.id AS "productId", p.name AS product, p.status::text AS status, p.variant_count < 2 AS alone
      FROM products p JOIN variants v ON v.product_id = p.id WHERE v.sku = ANY(${skus}::text[]) OR (v.sku IS NULL AND p.sku = ANY(${skus}::text[]))`;
    return new Map(rows.map((r) => [r.sku, r]));
  }

  /**
   * Cambia, quita o devuelve opciones, y a las demás del mismo producto no les pasa nada. Nunca deja un producto vacío: el que se
   * quedaría sin ninguna conserva las suyas y se archiva. Devuelve cuáles.
   */
  async reshape(tx: Tx, edits: OptionEdit[], by: string): Promise<Set<string>> {
    const empty = new Set<string>(), groups = [...Map.groupBy(edits, (e) => e.productId)];
    for (let i = 0; i < groups.length; i += CHUNK) {
      const wanted = new Map(groups.slice(i, i + CHUNK).map(([id, list]) => [id, new Map(list.map((e) => [e.sku, e.set]))]));
      const found = await tx.product.findMany({ where: { id: { in: [...wanted.keys()] } }, select: { id: true, sku: true, variants: { orderBy: { position: 'asc' } } } });
      const rows: (SavedOption & { product_id: string; position: number })[] = [], heads: { id: string; sku: string }[] = [];
      for (const p of found) {
        const sets = wanted.get(p.id)!, had = p.variants.map(({ label, price, available, sku, supplier, warehouse }) => ({ label, price, available, sku: sku ?? p.sku, supplier, warehouse })), known = new Set(had.map((o) => o.sku));
        const kept = had.flatMap((o) => { const set = sets.get(o.sku); return set === null ? [] : [{ ...o, ...set }]; });
        const next = numbered([...kept, ...[...sets].flatMap(([sku, set]) => (set?.label && !known.has(sku) ? [{ ...(set as SavedOption), sku }] : []))]);
        if (!next.length) { empty.add(p.id); continue; }
        // El SKU del producto es el de una de sus opciones: si se va esa, lo toma la que quede de primera
        if (!next.some((o) => o.sku === p.sku)) heads.push({ id: p.id, sku: next[0]!.sku! });
        rows.push(...next.map((o, position) => ({ ...o, position, product_id: p.id })));
      }
      const ids = [...new Set(rows.map((r) => r.product_id))];
      if (!ids.length) continue;
      await tx.$executeRaw`UPDATE products p SET sku = coalesce(h.sku, p.sku), updated_at = now(), updated_by = ${by} FROM unnest(${ids}::uuid[]) i(id) LEFT JOIN jsonb_to_recordset(${JSON.stringify(heads)}::jsonb) AS h(id uuid, sku text) ON h.id = i.id WHERE p.id = i.id`;
      await this.setVariants(tx, ids, rows);
    }
    await this.setStatus(tx, [...empty], 'ARCHIVED', by);
    return empty;
  }

  async setStatus(tx: Tx, ids: string[], status: 'ACTIVE' | 'ARCHIVED', by: string) {
    if (ids.length) await tx.$executeRaw`UPDATE products SET status = ${status}::"ProductStatus", updated_at = now(), updated_by = ${by} WHERE id = ANY(${ids}::uuid[])`;
  }
  async rename(tx: Tx, names: { id: string; name: string }[], by: string) {
    const rows = names.map((n) => ({ ...n, search: searchText(n.name) }));
    if (rows.length) await tx.$executeRaw`UPDATE products p SET name = x.name, search_text = x.search, updated_at = now(), updated_by = ${by} FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS x(id uuid, name text, search text) WHERE p.id = x.id`;
  }

  published(tags?: string[]) { return this.cache.invalidate('catalog', tags); }

  // ---- Imágenes ----
  /** Primero las de lo último que se guardó; dentro de una misma carga, en el orden en que se ven. */
  async imageUrls() {
    const rows = await this.db.$queryRaw<{ url: string }[]>`
      SELECT url FROM (
        SELECT unnest(image_urls) AS url, updated_at, position FROM products UNION ALL SELECT image_url, now(), 0 FROM categories WHERE image_url IS NOT NULL) all_of_them
      GROUP BY url ORDER BY max(updated_at) DESC, min(position)`;
    return rows.map((r) => r.url);
  }

  /** Pone fotos por SKU: las nuevas van primero, y detrás las que tuviera. */
  async addPhotos(items: { sku: string; imageUrls: string[] }[], by: string) {
    const known = await this.db.product.findMany({ where: { sku: { in: items.map((i) => i.sku) } }, select: { id: true } });
    if (!known.length) return { updated: 0 };
    return this.write(known.map((p) => p.id), async (tx) => ({ updated: await tx.$executeRaw`
      UPDATE products p SET updated_at = now(), updated_by = ${by}, image_urls = (ARRAY(
        SELECT u.url FROM unnest(ARRAY(SELECT jsonb_array_elements_text(x."imageUrls")) || p.image_urls) WITH ORDINALITY u(url, n) GROUP BY u.url ORDER BY min(u.n)))[1:12]
      FROM jsonb_to_recordset(${JSON.stringify(items)}::jsonb) AS x(sku text, "imageUrls" jsonb) WHERE p.sku = x.sku` }));
  }

  /** Los que podrían ser dueños de unas fotos: por su SKU, el de una de sus opciones o su nombre. */
  namesOf(skus: string[], names: string[]) {
    return this.db.$queryRaw<{ sku: string; name: string; skus: string[] }[]>`
      SELECT p.sku, p.search_text AS name, ARRAY(SELECT v.sku FROM variants v WHERE v.product_id = p.id AND v.sku IS NOT NULL) AS skus FROM products p
      WHERE p.id IN (SELECT id FROM products WHERE upper(sku) = ANY(${skus}::text[]) OR search_text = ANY(${names}::text[]) UNION SELECT product_id FROM variants WHERE upper(sku) = ANY(${skus}::text[]))`;
  }

  /** Cambia cada enlace por el nuestro, sin tocar el orden ni lo que alguien haya editado mientras tanto. */
  async replaceImages(urls: Map<string, string>) {
    const map = JSON.stringify(Object.fromEntries(urls)), sources = [...urls.keys()];
    const [products, categories] = await Promise.all([
      this.db.$queryRaw<{ id: string }[]>`SELECT id FROM products WHERE image_urls && ${sources}::text[] LIMIT ${CHUNK}`,
      this.db.$queryRaw<{ id: string }[]>`SELECT id FROM categories WHERE image_url = ANY(${sources}::text[]) LIMIT 1`,
    ]);
    if (!products.length && !categories.length) return;
    await this.write(categories.length || products.length === CHUNK ? EVERYTHING : products.map((p) => p.id), async (tx) => {
      await tx.$executeRaw`
        UPDATE products p SET image_urls = ARRAY(
          SELECT COALESCE(${map}::jsonb ->> u.url, u.url) FROM unnest(p.image_urls) WITH ORDINALITY AS u(url, n) ORDER BY u.n)
        WHERE p.image_urls && ${sources}::text[]`;
      await tx.$executeRaw`UPDATE categories SET image_url = ${map}::jsonb ->> image_url WHERE image_url = ANY(${sources}::text[])`;
    });
  }

  /** Cuántos de estos ya existen. Van en un solo parámetro: la base no acepta decenas de miles sueltos. */
  async countKnown(skus: string[]) {
    const [row] = await this.db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM products WHERE sku = ANY(${skus}::text[])`;
    return row!.n;
  }

  /** Las categorías que hay: `ids`, por su ruta "PADRE > HIJA"; `labels`, esa ruta por su id. */
  async categoryIndex(db: Tx | PrismaService = this.db) { return pathIndex(await db.category.findMany({ select: { id: true, name: true, parentId: true } })); }

  /** Todo el catálogo, una fila por variante, de a pocos miles de productos y en texto: ni la base ni este proceso cargan con todo a la vez. */
  async *exportRows(): AsyncGenerator<string> {
    const labels = Object.fromEntries((await this.categoryIndex()).labels);
    // Cada tanda sigue desde el último de la anterior: contando filas, borrar uno mientras tanto dejaría otro por fuera
    let last = { position: -1, id: '00000000-0000-0000-0000-000000000000' };
    for (;;) {
      const [page] = await this.db.$queryRaw<{ rows: string | null; position: number | null; id: string }[]>`
        WITH page AS (SELECT * FROM products WHERE (position, id) > (${last.position}, ${last.id}::uuid) ORDER BY position, id LIMIT ${EXPORT_CHUNK}),
          last AS (SELECT position, id FROM page ORDER BY position DESC, id DESC LIMIT 1)
        SELECT (SELECT position FROM last) AS position, (SELECT id FROM last) AS id, json_agg(json_build_array(p.sku, p.name, ${labels}::jsonb ->> p.category_id::text, p.description, p.option_name, v.label, v.price, array_to_string(p.image_urls, ' '), p.status, p.form_url, v.warehouse, v.supplier, v.sku)
                        ORDER BY p.position, p.id, v.position)::text AS rows
        FROM page p JOIN variants v ON v.product_id = p.id`;
      if (page?.position == null) return;
      if (page.rows) yield page.rows;
      last = { position: page.position, id: page.id };
    }
  }

  private async ensureCategories(tx: Tx, paths: string[][]) {
    const categories = await tx.category.findMany({ select: { id: true, name: true, parentId: true, slug: true, position: true } });
    const { ids } = pathIndex(categories), slugs = new Set(categories.map((c) => c.slug));
    // Las nuevas van después de sus hermanas, en el orden del archivo
    const last = new Map<string | null, number>();
    for (const c of categories) last.set(c.parentId, Math.max(last.get(c.parentId) ?? -1, c.position));
    for (const path of new Map(paths.map((p) => [pathKey(p), p])).values()) {
      for (let depth = 1; depth <= path.length; depth++) {
        const key = pathKey(path.slice(0, depth));
        if (ids.has(key)) continue;
        const name = path[depth - 1]!;
        // La dirección corta puede ser de otra: una de otra línea, o esta misma, que el dueño mudó de sitio
        const long = slugify(path.slice(0, depth).join(' '), 150);
        let slug = slugify(name);
        for (let n = 1; slugs.has(slug); n++) slug = n === 1 ? long : `${long}-${n}`;
        const parentId = depth > 1 ? ids.get(pathKey(path.slice(0, depth - 1)))! : null, position = (last.get(parentId) ?? -1) + 1;
        const created = await tx.category.create({ data: { name, slug, parentId, position } });
        ids.set(key, created.id); slugs.add(slug); last.set(parentId, position);
      }
    }
    return ids;
  }

  /** Una opción que en el archivo quedó en otro producto deja el suyo, si ese producto no viene en el archivo. Si era la única, el producto se archiva: no se borra nada. */
  private async release(tx: Tx, products: BulkProduct[], skus: string[]) {
    const left = await tx.$queryRaw<{ id: string; product_id: string; last: boolean }[]>`
      SELECT v.id, v.product_id, NOT EXISTS (SELECT 1 FROM variants o WHERE o.product_id = v.product_id AND (o.sku IS NULL OR o.sku <> ALL(${skus}::text[]))) AS last
      FROM variants v JOIN products p ON p.id = v.product_id WHERE v.sku = ANY(${skus}::text[]) AND p.sku <> ALL(${products.map((p) => p.sku)}::text[])`;
    if (!left.length) return;
    const [gone, moved] = [left.filter((v) => v.last), left.filter((v) => !v.last)];
    await tx.variant.deleteMany({ where: { id: { in: moved.map((v) => v.id) } } });
    await tx.variant.updateMany({ where: { id: { in: gone.map((v) => v.id) } }, data: { sku: null } });
    // La que queda sola deja de numerarse
    await tx.$executeRaw`UPDATE variants v SET label = ${storeLabel(0, 1)} WHERE product_id = ANY(${moved.map((v) => v.product_id)}::uuid[]) AND label ~ '^Opción \\d+$' AND NOT EXISTS (SELECT 1 FROM variants o WHERE o.product_id = v.product_id AND o.id <> v.id)`;
    await tx.product.updateMany({ where: { id: { in: gone.map((v) => v.product_id) } }, data: { status: 'ARCHIVED' } });
    await this.refreshDerived(tx, left.map((v) => v.product_id));
  }

  /** De qué producto es cada SKU del catálogo, y qué hay en esa línea: el nombre y la categoría de cada uno, en su orden. */
  async stocked(line?: string, db: Tx | PrismaService = this.db) {
    const { labels } = await this.categoryIndex(db), root = line && labels.get(line);
    const inside = new Map([...labels].filter(([, label]) => root && (label === root || label.startsWith(`${root} > `))).map(([id, label]) => [id, label.split(' > ')]));
    const [[row], products] = await Promise.all([
      db.$queryRaw<{ owners: Record<string, string> | null }[]>`
        SELECT jsonb_object_agg(sku, owner ORDER BY own) AS owners FROM (SELECT sku, sku AS owner, 0 AS own FROM products UNION ALL SELECT v.sku, p.sku, 1 FROM variants v JOIN products p ON p.id = v.product_id WHERE v.sku IS NOT NULL) s`,
      db.$queryRaw<{ sku: string; name: string; category: string; archived: boolean }[]>`SELECT sku, name, category_id::text AS category, status = 'ARCHIVED' AS archived FROM products WHERE category_id = ANY(${[...inside.keys()]}::uuid[]) ORDER BY position, id`,
    ]);
    return { owners: row!.owners ?? {}, products: products.map(({ category, ...p }) => ({ ...p, path: inside.get(category)! })) };
  }

  /** Deja esos productos con estas variantes, ni una más. Lo que no viene, como `available` en un archivo, se conserva; `given` dice qué datos internos sí vienen. */
  private async setVariants(tx: Tx, ids: string[], variants: (BulkOption & { product_id: string; position: number; available?: boolean })[], given: { sku?: boolean; supplier?: boolean; warehouse?: boolean } = { sku: true, supplier: true, warehouse: true }) {
    const rows = JSON.stringify(variants);
    await tx.$executeRaw`
      DELETE FROM variants v WHERE v.product_id = ANY(${ids}::uuid[]) AND NOT EXISTS (
        SELECT 1 FROM jsonb_to_recordset(${rows}::jsonb) AS x(product_id uuid, label text) WHERE x.product_id = v.product_id AND x.label = v.label)`;
    await tx.$executeRaw`
      INSERT INTO variants AS v (id, product_id, label, price, available, position, sku, supplier, warehouse)
      SELECT gen_random_uuid(), x.product_id, x.label, x.price, COALESCE(x.available, true), x.position, nullif(x.sku, p.sku), x.supplier, x.warehouse
      FROM jsonb_to_recordset(${rows}::jsonb) AS x(product_id uuid, label text, price int, available boolean, position int, sku text, supplier text, warehouse text) JOIN products p ON p.id = x.product_id
      ON CONFLICT (product_id, label) DO UPDATE SET price = EXCLUDED.price, position = EXCLUDED.position,
        available = CASE WHEN ${variants[0]?.available === undefined} THEN v.available ELSE EXCLUDED.available END,
        sku = CASE WHEN ${given.sku ?? false} THEN EXCLUDED.sku ELSE v.sku END, supplier = CASE WHEN ${given.supplier ?? false} THEN EXCLUDED.supplier ELSE v.supplier END,
        warehouse = CASE WHEN ${given.warehouse ?? false} THEN EXCLUDED.warehouse ELSE v.warehouse END`;
    await this.refreshDerived(tx, ids);
  }

  private async refreshDerived(tx: Tx, ids: string[]) {
    await tx.$executeRaw`
      UPDATE products p SET min_price = v.lo, max_price = v.hi, variant_count = v.total, internal_text = ' ' || regexp_replace(translate(lower(p.sku || v.inside), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]+', ' ', 'g')
      FROM (SELECT product_id, min(price) FILTER (WHERE available) lo, max(price) FILTER (WHERE available) hi, count(*)::int total,
              coalesce(string_agg(DISTINCT ' ' || concat_ws(' ', sku, supplier, warehouse), ''), '') AS inside
            FROM variants WHERE product_id = ANY(${ids}::uuid[]) GROUP BY product_id) v
      WHERE p.id = v.product_id`;
  }

  /** `touched`: los productos que cambian, y de ahí sale qué páginas hay que rehacer; o directamente cuáles son. */
  async write<T>(touched: string[] | { tags?: string[] }, run: (tx: Tx) => Promise<T>, limits?: { timeout: number; maxWait: number }): Promise<T> {
    const { result, tags } = await this.db.$transaction(async (tx) => {
      await takeTurn(tx);
      if (!Array.isArray(touched)) return { result: await run(tx), tags: touched.tags };
      const before = await onSale(tx, touched), result = await run(tx);
      return { result, tags: await this.pagesOf(tx, before, await onSale(tx, touched)) };
    }, limits);
    await this.published(tags);
    return result;
  }

  /** La ficha de cada producto y las listas donde sale: la general, la de su categoría y las de arriba. El árbol, solo si cambia cuántos hay. */
  private async pagesOf(tx: Tx, before: OnSale[], after: OnSale[]): Promise<string[]> {
    const rows = [...before, ...after];
    if (!rows.length) return [];
    const categories = new Map((await tx.category.findMany({ select: { id: true, slug: true, parentId: true } })).map((c) => [c.id, c]));
    const tags = new Set([catalogTag.list(), ...rows.map((r) => catalogTag.product(r.slug))]);
    for (const start of new Set(rows.map((r) => r.categoryId))) {
      const seen = new Set<string>();
      for (let at = categories.get(start); at && !seen.has(at.id); at = at.parentId ? categories.get(at.parentId) : undefined) { seen.add(at.id); tags.add(catalogTag.list(at.slug)); }
    }
    const places = (list: OnSale[]) => list.map((r) => r.categoryId).toSorted().join();
    if (places(before) !== places(after)) tags.add(catalogTag.tree);
    return [...tags];
  }
}

function pathIndex(categories: { id: string; name: string; parentId: string | null }[]) {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const ids = new Map<string, string>();
  const labels = new Map<string, string>();
  for (const category of categories) {
    const path: string[] = [];
    for (let at: typeof category | undefined = category; at && path.length < 20; at = at.parentId ? byId.get(at.parentId) : undefined) path.unshift(at.name);
    ids.set(pathKey(path), category.id);
    labels.set(category.id, path.join(' > '));
  }
  return { ids, labels };
}
