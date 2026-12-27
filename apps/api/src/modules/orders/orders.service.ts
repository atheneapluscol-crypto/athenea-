import { randomInt } from 'node:crypto';
import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import type { OrderInput, OrderQuery, SessionUser } from '@athenea/contracts';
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
  async create(input: z.output<typeof OrderInput>, user: SessionUser | undefined) {
    const [{ mode }, contact] = await Promise.all([this.site.get('catalogAccess'), this.site.get('contact')]);
    if (mode === 'distributors' && !user) throw new UnauthorizedException('Inicia sesión para hacer pedidos');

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
          data: { code: orderCode(), idempotencyKey, userId: user?.id, customerName, customerPhone, note, total: orderTotal(items), items: { create: items } },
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

  async list({ status, page, pageSize }: z.output<typeof OrderQuery>, userId?: string) {
    const where = { status, userId };
    const [items, total] = await Promise.all([
      this.db.order.findMany({ where, include: WITH_ITEMS, omit: { idempotencyKey: true }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      this.db.order.count({ where }),
    ]);
    return { items: items.map(plain), total, page, pageSize };
  }

  async setStatus(id: string, status: z.output<typeof OrderQuery>['status']) {
    return plain(await this.db.order.update({ where: { id }, data: { status }, omit: { idempotencyKey: true } }));
  }

  private findByKey(idempotencyKey: string) { return this.db.order.findUnique({ where: { idempotencyKey }, include: WITH_ITEMS }); }
}
