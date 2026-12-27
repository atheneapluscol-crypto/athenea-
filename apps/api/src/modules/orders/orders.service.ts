import { ConflictException, Injectable } from '@nestjs/common';
import type { OrderInput, OrderPeriod, OrderQuery, OrderReceipt, Top, Trend, TrendBy } from '@athenea/contracts';
import type { z } from 'zod';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../platform/prisma.service.js';
import { shortCode } from '../../platform/text.js';
import { CatalogService } from '../catalog/index.js';
import { since, TREND, trendRange } from './periods.js';
import { orderMessage, orderTotal } from './message.js';

const WITH_ITEMS = { items: { omit: { orderId: true, variantId: true }, orderBy: { id: 'asc' as const } } };
const plain = <T extends { total: bigint }>(order: T) => ({ ...order, total: Number(order.total) });

@Injectable()
export class OrdersService {
  constructor(private readonly db: PrismaService, private readonly catalog: CatalogService) {}

  /** Los precios salen de la base; lo que envíe el navegador no cuenta. */
  async create(input: z.output<typeof OrderInput>): Promise<OrderReceipt> {
    let order = await this.findByKey(input.idempotencyKey);
    if (!order) {
      const variants = new Map((await this.catalog.sellableVariants(input.items.map((i) => i.variantId))).map((v) => [v.id, v]));
      const unavailable = input.items.filter((i) => !variants.has(i.variantId)).map((i) => i.variantId);
      if (unavailable.length) throw new ConflictException({ statusCode: 409, message: 'Hay productos que ya no están disponibles', unavailable });
      const items = input.items.map(({ variantId, quantity }) => {
        const v = variants.get(variantId)!;
        return { variantId, quantity, productName: v.product.name, variantLabel: v.label, unitPrice: v.price };
      });
      const { idempotencyKey } = input;
      try {
        order = await this.db.order.create({
          data: { code: shortCode(), idempotencyKey, total: orderTotal(items), items: { create: items } },
          include: WITH_ITEMS,
        });
      } catch (error) {
        // Dos envíos simultáneos con la misma clave: el segundo recibe el pedido del primero
        order = (error as { code?: string }).code === 'P2002' ? await this.findByKey(idempotencyKey) : null;
        if (!order) throw error;
      }
    }
    return { code: order.code, total: Number(order.total), message: orderMessage(order) };
  }

  /** Se busca por el código que llega en el mensaje, o por producto. */
  async list({ period, q, page, pageSize }: z.output<typeof OrderQuery>) {
    const like = { contains: q, mode: 'insensitive' as const };
    const base = q ? { OR: [{ code: like }, { items: { some: { productName: like } } }] } : {};
    const [items, counts] = await Promise.all([
      this.db.order.findMany({ where: { ...base, ...(period ? { createdAt: { gte: since(period) } } : {}) }, include: WITH_ITEMS, omit: { idempotencyKey: true }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      this.counts(q),
    ]);
    return { items: items.map(plain), total: counts[period ?? 'ALL'], page, pageSize, counts };
  }

  /** Cuántas consultas llegan, contra el periodo anterior, y qué las mueve. */
  async trend(by: z.output<typeof TrendBy>): Promise<Trend> {
    const { keys, from, previous } = trendRange(by);
    const [rows, before, lines, products] = await Promise.all([
      this.db.$queryRaw<{ from: string; count: number }[]>`
        SELECT date_trunc(${TREND[by].unit}, created_at AT TIME ZONE 'America/Bogota')::date::text AS "from", count(*)::int AS count
        FROM orders WHERE created_at >= ${from} GROUP BY 1`,
      this.db.order.count({ where: { createdAt: { gte: previous.from, lt: previous.to } } }),
      this.db.$queryRaw<Trend['lines']>`
        WITH RECURSIVE tree AS (
          SELECT id, name AS line FROM categories WHERE parent_id IS NULL
          UNION ALL SELECT c.id, t.line FROM categories c JOIN tree t ON c.parent_id = t.id
        )
        SELECT name, count(*)::int AS count FROM (
          SELECT t.line AS name FROM order_items i JOIN orders o ON o.id = i.order_id
          LEFT JOIN variants v ON v.id = i.variant_id LEFT JOIN products p ON p.id = v.product_id LEFT JOIN tree t ON t.id = p.category_id
          WHERE o.created_at >= ${from} GROUP BY i.order_id, 1) once
        GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 8`,
      this.topSince(from),
    ]);
    const counted = new Map(rows.map((r) => [r.from, r.count]));
    const points = keys.map((key) => ({ from: key, count: counted.get(key) ?? 0 }));
    return { by, points, total: points.reduce((sum, p) => sum + p.count, 0), previous: before, lines, products };
  }

  /** Todos los periodos en una sola pasada. */
  async counts(q?: string) {
    const like = `%${q?.replace(/[\\%_]/g, '\\$&')}%`;
    const found = q ? Prisma.sql`WHERE code ILIKE ${like} OR id IN (SELECT order_id FROM order_items WHERE product_name ILIKE ${like})` : Prisma.empty;
    const [row] = await this.db.$queryRaw<Record<z.output<typeof OrderPeriod> | 'ALL', number>[]>`
      SELECT (count(*) FILTER (WHERE created_at >= ${since('TODAY')}))::int AS "TODAY", (count(*) FILTER (WHERE created_at >= ${since('WEEK')}))::int AS "WEEK",
        (count(*) FILTER (WHERE created_at >= ${since('MONTH')}))::int AS "MONTH", count(*)::int AS "ALL" FROM orders ${found}`;
    return row!;
  }

  top(period?: z.output<typeof OrderPeriod>) { return this.topSince(period ? since(period) : new Date(0)); }

  /** En cuántas consultas aparece cada producto: dos variantes del mismo en una consulta cuentan una vez. */
  private topSince(from: Date) {
    return this.db.$queryRaw<Top[]>`
      SELECT name, count(*)::int AS count FROM (
        SELECT i.product_name AS name FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.created_at >= ${from} GROUP BY i.order_id, 1) once
      GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 6`;
  }

  private findByKey(idempotencyKey: string) { return this.db.order.findUnique({ where: { idempotencyKey }, include: WITH_ITEMS }); }
}
