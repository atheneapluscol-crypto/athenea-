import { Injectable, NotFoundException } from '@nestjs/common';
import type { CategoryNode, ProductQuery } from '@athenea/contracts';
import type { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { CacheService } from '../../platform/cache.service.js';
import { PrismaService } from '../../platform/prisma.service.js';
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
export const searchWhere = (q?: string): Prisma.ProductWhereInput =>
  q ? { AND: searchWords(q).map((word) => ({ searchText: { contains: word } })) } : {};

/** Lo que la tarjeta dice de las variantes: qué se puede elegir y si queda algo disponible. */
const summary = (variants: { label: string; available: boolean }[]) => ({
  options: variants.length > 1 ? variants.map((v) => v.label) : [], available: variants.some((v) => v.available),
});

/** Lectura pública. Toda ruta de aquí ve solo productos activos en categorías activas. */
@Injectable()
export class CatalogService {
  constructor(private readonly db: PrismaService, private readonly cache: CacheService) {}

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
      select: { id: true, label: true, price: true, product: { select: { name: true } } },
    });
  }

  private async tree() { return JSON.parse(await this.categoriesJson()) as CategoryNode[]; }

  private async queryProducts({ q, category, sort, page, pageSize }: ProductFilters) {
    const tree = await this.tree();
    const node = category ? findNode(tree, category) : undefined;
    if (category && !node) throw new NotFoundException('Categoría no encontrada');
    const branch = node ? [node] : tree;
    const where: Prisma.ProductWhereInput = {
      status: 'ACTIVE', categoryId: { in: collectIds(branch) }, ...searchWhere(q),
    };
    const [rows, total] = await Promise.all([
      this.db.product.findMany({
        where, orderBy: ORDER_BY[sort], skip: (page - 1) * pageSize, take: pageSize,
        select: {
          id: true, slug: true, name: true, imageUrls: true, optionName: true, minPrice: true, maxPrice: true, variantCount: true,
          category: { select: { slug: true, name: true } },
          variants: { orderBy: [{ position: 'asc' }, { id: 'asc' }], select: { label: true, available: true } },
        },
      }),
      searchWords(q ?? '').length ? this.db.product.count({ where }) : countIn(branch)!,
    ]);
    const items = rows.map(({ imageUrls, variants, ...p }) => ({ ...p, imageUrl: imageUrls[0] ?? null, ...summary(variants) }));
    return { items, total, page, pageSize };
  }
}
