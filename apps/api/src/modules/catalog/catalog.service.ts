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
export const searchWhere = (q?: string): Prisma.ProductWhereInput =>
  q ? { AND: normalize(q).split(' ').filter(Boolean).map((word) => ({ searchText: { contains: word } })) } : {};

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

  productsJson(filters: ProductFilters): Promise<string> {
    const { q, category, sort, page, pageSize } = filters;
    // El texto libre es infinito: guardarlo permitiría llenar Redis desde fuera
    if (q) return this.queryProducts(filters).then((r) => JSON.stringify(r));
    return this.cache.json('catalog', `list:${category ?? ''}:${sort}:${page}:${pageSize}`, () => this.queryProducts(filters));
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
      const { id, name, description, imageUrls, category, optionName, minPrice, maxPrice, variants } = row;
      return { id, slug, name, description, imageUrl: imageUrls[0] ?? null, imageUrls, category, optionName, minPrice, maxPrice, variantCount: variants.length, ...summary(variants), variants };
    });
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
    const where: Prisma.ProductWhereInput = {
      status: 'ACTIVE', categoryId: { in: collectIds(node ? [node] : tree) }, ...searchWhere(q),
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
      this.db.product.count({ where }),
    ]);
    const items = rows.map(({ imageUrls, variants, ...p }) => ({ ...p, imageUrl: imageUrls[0] ?? null, ...summary(variants) }));
    return { items, total, page, pageSize };
  }
}
