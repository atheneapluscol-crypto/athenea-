import { ConflictException, Injectable } from '@nestjs/common';
import type { OrderInput, OrderQuery } from '@athenea/contracts';
import type { z } from 'zod';
import { PrismaService } from '../../platform/prisma.service.js';
import { shortCode, whatsappUrl } from '../../platform/text.js';
import { CatalogService } from '../catalog/index.js';
import { SiteService } from '../site/index.js';
import { since } from './periods.js';
import { orderMessage, orderTotal } from './whatsapp.js';

const WITH_ITEMS = { items: { omit: { orderId: true, variantId: true }, orderBy: { id: 'asc' as const } } };
const plain = <T extends { total: bigint }>(order: T) => ({ ...order, total: Number(order.total) });

@Injectable()
export class OrdersService {
  constructor(private readonly db: PrismaService, private readonly catalog: CatalogService, private readonly site: SiteService) {}

  /** Los precios salen de la base; lo que envíe el navegador no cuenta. */
  async create(input: z.output<typeof OrderInput>) {
    const contact = await this.site.get('contact');
    let order = await this.findByKey(input.idempotencyKey);
    if (!order) {
      const variants = new Map((await this.catalog.sellableVariants(input.items.map((i) => i.variantId))).map((v) => [v.id, v]));
      const unavailable = input.items.filter((i) => !variants.has(i.variantId)).map((i) => i.variantId);
      if (unavailable.length) throw new ConflictException({ statusCode: 409, message: 'Hay productos que ya no están disponibles', unavailable });
      const items = input.items.map(({ variantId, quantity }) => {
        const v = variants.get(variantId)!;
        return { variantId, quantity, productName: v.product.name, variantLabel: v.label, unitPrice: v.price };
      });
      const { customerName, customerPhone, note, idempotencyKey } = input;
      try {
        order = await this.db.order.create({
          data: { code: shortCode(), idempotencyKey, customerName, customerPhone, note, total: orderTotal(items), items: { create: items } },
          include: WITH_ITEMS,
        });
      } catch (error) {
        // Dos envíos simultáneos con la misma clave: el segundo recibe el pedido del primero
        order = (error as { code?: string }).code === 'P2002' ? await this.findByKey(idempotencyKey) : null;
        if (!order) throw error;
      }
    }
    return { code: order.code, total: Number(order.total), whatsappUrl: whatsappUrl(contact.whatsapp, orderMessage(order)) };
  }

  /** Se busca por el código que llega en el mensaje de WhatsApp, por nombre o por producto. */
  async list({ period, q, page, pageSize }: z.output<typeof OrderQuery>) {
    const like = { contains: q, mode: 'insensitive' as const };
    const base = q ? { OR: [{ code: like }, { customerName: like }, { items: { some: { productName: like } } }] } : {};
    const [items, counts, topProducts] = await Promise.all([
      this.db.order.findMany({ where: { ...base, ...(period ? { createdAt: { gte: since(period) } } : {}) }, include: WITH_ITEMS, omit: { idempotencyKey: true }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      this.counts(base), this.topProducts(period),
    ]);
    return { items: items.map(plain), total: counts[period ?? 'ALL'], page, pageSize, counts, topProducts };
  }

  /** Lo del resumen del panel. */
  async overview() {
    const [counts, topProducts] = await Promise.all([this.counts(), this.topProducts('MONTH')]);
    return { ...counts, topProducts };
  }

  private async counts(base = {}) {
    const from = (period: 'TODAY' | 'WEEK' | 'MONTH') => this.db.order.count({ where: { ...base, createdAt: { gte: since(period) } } });
    const [TODAY, WEEK, MONTH, ALL] = await Promise.all([from('TODAY'), from('WEEK'), from('MONTH'), this.db.order.count({ where: base })]);
    return { TODAY, WEEK, MONTH, ALL };
  }

  /** En cuántas consultas aparece cada producto. */
  private topProducts(period?: 'TODAY' | 'WEEK' | 'MONTH') {
    return this.db.$queryRaw<{ name: string; count: number }[]>`
      SELECT i.product_name AS name, count(DISTINCT i.order_id)::int AS count FROM order_items i JOIN orders o ON o.id = i.order_id
      WHERE o.created_at >= ${period ? since(period) : new Date(0)} GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 6`;
  }

  private findByKey(idempotencyKey: string) { return this.db.order.findUnique({ where: { idempotencyKey }, include: WITH_ITEMS }); }
}
