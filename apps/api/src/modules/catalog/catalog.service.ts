import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ownImage, type CategoryNode, type ProductCard, type ProductQuery } from '@athenea/contracts';
import type { z } from 'zod';
import { Prisma } from '../../generated/prisma/client.js';
import { CacheService } from '../../platform/cache.service.js';
import { CONFIG, type ConfigValues } from '../../platform/config.js';
import { PrismaService } from '../../platform/prisma.service.js';
import { createStorage, type FileStorage } from '../../platform/storage.js';
import { normalize } from '../../platform/text.js';
import { buildTree, collectIds, findNode } from './tree.js';

export type ProductFilters = z.output<typeof ProductQuery>;

export const ORDER_BY: Record<ProductFilters['sort'], Prisma.ProductOrderByWithRelationInput[]> = {
  default: [{ position: 'asc' }, { id: 'asc' }],
  price_asc: [{ minPrice: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
  price_desc: [{ minPrice: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }],
  newest: [{ createdAt: 'desc' }, { id: 'desc' }],
  name: [{ name: 'asc' }, { id: 'asc' }],
};
/** Cuántos productos tiene el árbol, o una de sus ramas. */
const countIn = (tree: CategoryNode[], slug?: string) => { const nodes = slug ? [findNode(tree, slug)] : tree; return nodes.includes(undefined) ? undefined : nodes.reduce((sum, c) => sum + c!.productCount, 0); };

/** Los tamaños que pide la web: portada de una sección, catálogo y mapa del sitio. */
const PAGE_SIZES = new Set([5, 24, 48, 100]);
/** Google acepta 50.000 direcciones por archivo; así cada uno queda liviano. */
export const SLUGS_PER_PART = 10_000;
export const searchWords = (q: string) => normalize(q).split(' ').filter(Boolean);
/** "relojes" también busca "reloj": sin esto, quien escribe en plural se queda sin casi nada. Lo que sale es comienzo de la palabra, así que nunca encuentra menos. */
export const singular = (word: string) => (word.length > 4 ? word.replace(/([djlnrz])es$|([^s])s$/, '$1$2') : word);
/** Una o dos letras buscan el comienzo de una palabra: "tv" es TV, no las de en medio de otra. Y así la base las encuentra por su índice. */
export const wordWhere = (word: string): Prisma.ProductWhereInput => (word.length > 2 ? { searchText: { contains: singular(word) } } : { OR: [{ searchText: { startsWith: word } }, { searchText: { contains: ` ${word}` } }] });
export const searchWhere = (q?: string): Prisma.ProductWhereInput => (q ? { AND: searchWords(q).map(wordWhere) } : {});

/** Lo que la tarjeta dice de las variantes: qué se puede elegir y si queda algo disponible. */
const summary = (variants: { label: string; available: boolean }[]) => ({
  options: variants.length > 1 ? variants.map((v) => v.label) : [], available: variants.some((v) => v.available),
});

/** Lectura pública. Toda ruta de aquí ve solo productos activos en categorías activas. */
@Injectable()
export class CatalogService {
  private readonly storage: FileStorage | null;
  constructor(private readonly db: PrismaService, private readonly cache: CacheService, @Inject(CONFIG) config: ConfigValues) { this.storage = createStorage(config); }

  categoriesJson() {
    return this.cache.json('catalog', 'tree', async () => {
      const [categories, counts] = await Promise.all([
        this.db.category.findMany(),
        this.db.product.groupBy({ by: ['categoryId'], where: { status: 'ACTIVE' }, _count: true }),
      ]);
      return buildTree(categories, new Map(counts.map((c) => [c.categoryId, c._count])));
    });
  }

  async productsJson(filters: ProductFilters): Promise<string> {
    const { q, category, sort, page, pageSize } = filters;
    const words = q && searchWords(q).join(' ');
    // El texto y el tamaño de página los inventa cualquiera: en Redis permitirían llenarlo desde fuera. En memoria hay tope
    const local = !!words || !PAGE_SIZES.has(pageSize);
    if (!words && page > 1) {
      // El árbol ya dice cuántos hay: una página que no existe no llega a la base ni se guarda
      const total = countIn(await this.tree(), category);
      if (total !== undefined && (page - 1) * pageSize >= total) return JSON.stringify({ items: [], total, page, pageSize });
    }
    return this.cache.json('catalog', `list:${category ?? ''}:${sort}:${page}:${pageSize}:${words ?? ''}`, () => this.queryProducts(filters), { local, ttlSeconds: words ? 20 : 60 });
  }

  productJson(slug: string): Promise<string> {
    return this.cache.json('catalog', `product:${slug}`, async () => {
      const tree = await this.tree();
      const row = await this.db.product.findFirst({
        where: { slug, status: 'ACTIVE', categoryId: { in: collectIds(tree) } },
        include: {
          category: { select: { slug: true, name: true } },
          variants: { orderBy: [{ position: 'asc' }, { id: 'asc' }], select: { id: true, label: true, price: true, available: true } },
        },
      });
      if (!row) throw new NotFoundException('Producto no encontrado');
      const { id, name, description, formUrl, imageUrls, category, optionName, minPrice, maxPrice, variants } = row;
      return { id, slug, name, description, formUrl, imageUrl: imageUrls[0] ?? null, imageUrls, category, optionName, minPrice, maxPrice, variantCount: variants.length, ...summary(variants), variants };
    });
  }

  /** Las direcciones de todas las fichas, por tandas: para el mapa del sitio. */
  slugsJson(part: number): Promise<string> {
    return this.cache.json('catalog', `slugs:${part}`, async () => {
      const rows = await this.db.product.findMany({ where: { status: 'ACTIVE', categoryId: { in: collectIds(await this.tree()) } }, orderBy: { id: 'asc' }, skip: part * SLUGS_PER_PART, take: SLUGS_PER_PART, select: { slug: true } });
      return rows.map((r) => r.slug);
    }, { local: true, ttlSeconds: 600 });
  }

  /** Precios reales para armar un pedido; lo no visible o agotado no aparece. */
  async sellableVariants(ids: string[]) {
    const visible = collectIds(await this.tree());
    return this.db.variant.findMany({
      where: { id: { in: ids }, available: true, product: { status: 'ACTIVE', categoryId: { in: visible } } },
      select: { id: true, label: true, price: true, sku: true, supplier: true, warehouse: true, product: { select: { name: true, sku: true } } },
    });
  }

  private async tree() { return JSON.parse(await this.categoriesJson()) as CategoryNode[]; }

  /** La foto en 150 bytes, para que la lista ya la traiga escrita: se ve borrosa desde el primer instante. Si falta, queda su color. */
  private async mini(url?: string): Promise<string | null> {
    const own = url && ownImage(url), file = own && await this.storage?.read(own.mini)?.catch(() => null);
    return file ? `data:image/webp;base64,${file.toString('base64')}` : null;
  }

  /**
   * Una búsqueda sin orden escogido va de lo más parecido a lo menos: los que empiezan por lo escrito, los que empiezan por su primera palabra
   * y traen las demás, los que las traen todas, y al final donde están dentro de otra ("olla" en "collar"). Entre iguales, el orden del dueño.
   */
  private async closest(words: string[], categoryIds: string[], { skip, take }: { skip: number; take: number }): Promise<string[]> {
    const text = Prisma.sql`(' ' || p.search_text || ' ')`, starts = words.map((w) => ` ${singular(w)}`);
    const all = Prisma.join(starts.map((w) => Prisma.sql`position(${w} IN ${text}) > 0`), ' AND ');
    // Las palabras son solo letras y números (`normalize`): no traen comodines
    const match = Prisma.join(words.map((w, i) => (w.length > 2 ? Prisma.sql`p.search_text LIKE ${`%${singular(w)}%`}` : Prisma.sql`(p.search_text LIKE ${`${w}%`} OR p.search_text LIKE ${`%${starts[i]}%`})`)), ' AND ');
    const rows = await this.db.$queryRaw<{ id: string }[]>`
      SELECT p.id FROM products p WHERE p.status = 'ACTIVE' AND p.category_id = ANY(${categoryIds}::uuid[]) AND ${match}
      ORDER BY CASE WHEN starts_with(${text}, ${` ${words.join(' ')} `}) THEN 0 WHEN NOT (${all}) THEN 3 WHEN starts_with(${text}, ${starts[0]!}) THEN 1 ELSE 2 END, p.position, p.id
      OFFSET ${skip} LIMIT ${take}`;
    return rows.map((r) => r.id);
  }

  private async queryProducts({ q, category, sort, page, pageSize }: ProductFilters) {
    const tree = await this.tree();
    const node = category ? findNode(tree, category) : undefined;
    if (category && !node) throw new NotFoundException('Categoría no encontrada');
    const branch = node ? [node] : tree;
    const where: Prisma.ProductWhereInput = {
      status: 'ACTIVE', categoryId: { in: collectIds(branch) }, ...searchWhere(q),
    };
    const words = searchWords(q ?? ''), slice = { skip: (page - 1) * pageSize, take: pageSize };
    const ranked = words.length && sort === 'default' ? await this.closest(words, collectIds(branch), slice) : null;
    const [found, total] = await Promise.all([
      this.db.product.findMany({
        ...(ranked ? {} : { orderBy: ORDER_BY[sort], ...slice }), where: ranked ? { id: { in: ranked } } : where,
        select: {
          id: true, slug: true, name: true, imageUrls: true, optionName: true, minPrice: true, maxPrice: true, variantCount: true,
          category: { select: { slug: true, name: true } },
          variants: { orderBy: [{ position: 'asc' }, { id: 'asc' }], select: { label: true, available: true } },
        },
      }),
      words.length ? this.db.product.count({ where }) : countIn(branch)!,
    ]);
    const rows = ranked ? found.toSorted((a, b) => ranked.indexOf(a.id) - ranked.indexOf(b.id)) : found;
    const items: ProductCard[] = await Promise.all(rows.map(async ({ imageUrls, variants, ...p }) => ({ ...p, imageUrl: imageUrls[0] ?? null, mini: await this.mini(imageUrls[0]), ...summary(variants) })));
    return { items, total, page, pageSize };
  }
}
