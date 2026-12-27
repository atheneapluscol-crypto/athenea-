import { randomInt } from 'node:crypto';
import { ConflictException, Injectable } from '@nestjs/common';
import type { OrderInput, OrderQuery } from '@athenea/contracts';
import type { z } from 'zod';
import { PrismaService } from '../../platform/prisma.service.js';
import { CatalogService } from '../catalog/index.js';
import { SiteService } from '../site/index.js';
import { orderMessage, orderTotal, whatsappUrl } from './whatsapp.js';

// Sin 0/O ni 1/I/L: el código se dicta y se escribe a mano
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const orderCode = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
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
          data: { code: orderCode(), idempotencyKey, customerName, customerPhone, note, total: orderTotal(items), items: { create: items } },
          include: WITH_ITEMS,
        });
      } catch (error) {
        // Dos envíos simultáneos con la misma clave: el segundo recibe el pedido del primero
        order = (error as { code?: string }).code === 'P2002' ? await this.findByKey(idempotencyKey) : null;
        if (!order) throw error;
      }
    }
    const { code, status } = order;
    return { code, status, total: Number(order.total), whatsappUrl: whatsappUrl(contact.whatsapp, orderMessage(order)) };
  }

  /** Se busca por el código que llega en el mensaje de WhatsApp, por nombre o por producto. */
  async list({ status, q, page, pageSize }: z.output<typeof OrderQuery>) {
    const like = { contains: q, mode: 'insensitive' as const };
    const base = q ? { OR: [{ code: like }, { customerName: like }, { items: { some: { productName: like } } }] } : {};
    const [items, groups] = await Promise.all([
      this.db.order.findMany({ where: { ...base, status }, include: WITH_ITEMS, omit: { idempotencyKey: true }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      this.db.order.groupBy({ by: ['status'], where: base, _count: true }),
    ]);
    const counts = { NEW: 0, IN_PROGRESS: 0, COMPLETED: 0, CANCELLED: 0, ...Object.fromEntries(groups.map((g) => [g.status, g._count])) };
    const total = status ? counts[status] : Object.values(counts).reduce((a, b) => a + b, 0);
    return { items: items.map(plain), total, page, pageSize, counts };
  }

  async setStatus(id: string, status: z.output<typeof OrderQuery>['status']) {
    return plain(await this.db.order.update({ where: { id }, data: { status }, omit: { idempotencyKey: true } }));
  }

  private findByKey(idempotencyKey: string) { return this.db.order.findUnique({ where: { idempotencyKey }, include: WITH_ITEMS }); }
}
