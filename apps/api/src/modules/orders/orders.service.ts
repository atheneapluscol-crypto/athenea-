import { ConflictException, Injectable } from '@nestjs/common';
import type { OrderInput, OrderPeriod, OrderQuery, OrderReceipt, OrderStatus, Top, Trend, TrendBy } from '@athenea/contracts';
import type { z } from 'zod';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../platform/prisma.service.js';
import { shortCode } from '../../platform/text.js';
import { CatalogService } from '../catalog/index.js';
import { countedUntil, tallied } from './days.js';
import { dayOf, since, startOfDay, TREND, trendRange } from './periods.js';
import { orderMessage, orderTotal } from './message.js';

const WITH_ITEMS = { items: { omit: { orderId: true, variantId: true }, orderBy: { id: 'asc' as const } } };
/** De quién es lo que se pide, para quien atiende. En la página no sale. Sin proveedor ni bodega no hay nada que aclarar. */
const sourceOf = (v: { sku: string | null; supplier: string | null; warehouse: string | null; product: { sku: string } }) => (v.supplier || v.warehouse ? [v.sku ?? v.product.sku, v.supplier, v.warehouse].filter(Boolean).join(' · ') : null);
/** Antes de la primera consulta. */
const EVER = startOfDay(0);
type Counts = Record<z.output<typeof OrderPeriod> | 'ALL', number>;
const plain = <T extends { total: bigint; status: string }>(order: T) => ({ ...order, total: Number(order.total), status: order.status as OrderStatus });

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
        return { variantId, quantity, productName: v.product.name, variantLabel: v.label, unitPrice: v.price, source: sourceOf(v) };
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
    const from = period ? since(period) : EVER, skip = (page - 1) * pageSize;
    const found = q ? await this.search(q, from, skip, pageSize) : undefined;
    const these: Prisma.OrderFindManyArgs = found ? { where: { id: { in: found.ids } } } : { where: { createdAt: { gte: from } }, skip, take: pageSize };
    const [items, counts] = await Promise.all([
      this.db.order.findMany({ ...these, include: WITH_ITEMS, omit: { idempotencyKey: true }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }),
      found?.counts ?? this.counts(),
    ]);
    return { items: items.map(plain), total: counts[period ?? 'ALL'], page, pageSize, counts };
  }

  /** Lo que coincide, contado en todos los periodos, y una página del que se mira. Cada parte por su índice: con un OR se leería todo. */
  private async search(q: string, from: Date, skip: number, take: number) {
    const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    const [row] = await this.db.$queryRaw<(Counts & { ids: string[] })[]>`
      WITH found AS MATERIALIZED (
        SELECT id, created_at FROM orders WHERE id IN (
          SELECT id FROM orders WHERE code ILIKE ${like}
          UNION SELECT id FROM orders WHERE document ILIKE ${like}
          UNION SELECT order_id FROM order_items WHERE product_name ILIKE ${like}
        ))
      SELECT (count(*) FILTER (WHERE created_at >= ${since('TODAY')}))::int AS "TODAY", (count(*) FILTER (WHERE created_at >= ${since('WEEK')}))::int AS "WEEK",
        (count(*) FILTER (WHERE created_at >= ${since('MONTH')}))::int AS "MONTH", count(*)::int AS "ALL",
        ARRAY(SELECT id::text FROM found WHERE created_at >= ${from} ORDER BY created_at DESC, id DESC LIMIT ${take} OFFSET ${skip}) AS ids FROM found`;
    const { ids, ...counts } = row!;
    return { ids, counts };
  }

  /** Cuántas consultas llegan, contra el periodo anterior, y qué las mueve. */
  async trend(by: z.output<typeof TrendBy>): Promise<Trend> {
    const { keys, from, previous } = trendRange(by), until = await countedUntil(this.db), days = tallied(until, from);
    const [rows, before, lines, products] = await Promise.all([
      this.db.$queryRaw<{ from: string; count: number }[]>`SELECT date_trunc(${TREND[by].unit}, day::timestamp)::date::text AS "from", sum(count)::int AS count FROM ${days} WHERE kind = 'total' GROUP BY 1`,
      this.db.$queryRaw<{ count: number }[]>`SELECT COALESCE(sum(count), 0)::int AS count FROM ${tallied(until, previous.from, previous.to)} WHERE kind = 'total'`,
      this.db.$queryRaw<Trend['lines']>`
        SELECT c.name, sum(count)::int AS count FROM ${days} LEFT JOIN categories c ON c.id::text = days.name WHERE kind = 'line' GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 8`,
      this.most(days),
    ]);
    const counted = new Map(rows.map((r) => [r.from, r.count]));
    const points = keys.map((key) => ({ from: key, count: counted.get(key) ?? 0 }));
    return { by, points, total: points.reduce((sum, p) => sum + p.count, 0), previous: before[0]!.count, lines, products };
  }

  /** Todos los periodos en una sola pasada. */
  async counts() {
    const from = (period: z.output<typeof OrderPeriod>) => Prisma.sql`COALESCE(sum(count) FILTER (WHERE day >= ${dayOf(since(period))}::date), 0)::int`;
    const [row] = await this.db.$queryRaw<Counts[]>`
      SELECT ${from('TODAY')} AS "TODAY", ${from('WEEK')} AS "WEEK", ${from('MONTH')} AS "MONTH", COALESCE(sum(count), 0)::int AS "ALL"
      FROM ${tallied(await countedUntil(this.db), EVER)} WHERE kind = 'total'`;
    return row!;
  }

  async top(period?: z.output<typeof OrderPeriod>) { return this.most(tallied(await countedUntil(this.db), period ? since(period) : EVER)); }

  /** En cuántas consultas aparece cada producto. */
  private most(days: Prisma.Sql) { return this.db.$queryRaw<Top[]>`SELECT name, sum(count)::int AS count FROM ${days} WHERE kind = 'product' GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 6`; }

  private findByKey(idempotencyKey: string) { return this.db.order.findUnique({ where: { idempotencyKey }, include: WITH_ITEMS }); }
}
