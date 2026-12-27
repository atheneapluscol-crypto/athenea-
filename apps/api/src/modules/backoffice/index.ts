import { Controller, Get, Inject, Injectable, Logger, Module, Query, ServiceUnavailableException, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { Paging } from '@athenea/contracts';
import type { Redis } from 'ioredis';
import { mergeMap } from 'rxjs';
import type { z } from 'zod';
import { REDIS } from '../../platform/cache.service.js';
import { Access, zod, type Req } from '../../platform/http.js';
import { PrismaService } from '../../platform/prisma.service.js';

/** Registra quién cambió qué en el panel. Guarda los nombres de los campos, nunca sus valores. */
@Injectable()
class AuditInterceptor implements NestInterceptor {
  private readonly log = new Logger('Audit');
  constructor(private readonly db: PrismaService) {}
  intercept(ctx: ExecutionContext, next: CallHandler) {
    const req = ctx.switchToHttp().getRequest<Req>();
    const path = req.url.split('?')[0]!;
    if (req.method === 'GET' || !req.user || !path.startsWith('/admin/')) return next.handle();
    const body = req.body;
    const fields = body && typeof body === 'object' && !Array.isArray(body) ? Object.keys(body).slice(0, 50) : [];
    const actorId = req.user.id;
    return next.handle().pipe(mergeMap(async (result: unknown) => {
      // El cambio ya se guardó: si falla la auditoría se avisa, no se le miente al usuario con un error
      await this.db.auditLog.create({ data: { actorId, method: req.method, path, fields } }).catch((e) => this.log.error(e));
      return result;
    }));
  }
}

@Controller('admin') @Access('admin')
class BackofficeController {
  constructor(private readonly db: PrismaService) {}

  @Get('dashboard')
  async dashboard() {
    const since = new Date(Date.now() - 30 * 86_400_000);
    const [products, noPrice, noImage, orders, referrals, last30, sales, top] = await Promise.all([
      this.db.product.groupBy({ by: ['status'], _count: true }),
      this.db.product.count({ where: { status: { not: 'ARCHIVED' }, variants: { some: { price: null } } } }),
      this.db.product.count({ where: { status: { not: 'ARCHIVED' }, imageUrls: { isEmpty: true } } }),
      this.db.order.groupBy({ by: ['status'], _count: true }),
      this.db.referral.groupBy({ by: ['status'], _count: true }),
      this.db.order.count({ where: { createdAt: { gte: since } } }),
      this.db.order.aggregate({ where: { status: 'COMPLETED', createdAt: { gte: since } }, _sum: { total: true }, _count: true }),
      this.db.$queryRaw<{ name: string; count: number }[]>`
        SELECT i.product_name AS name, count(DISTINCT i.order_id)::int AS count FROM order_items i JOIN orders o ON o.id = i.order_id
        WHERE o.created_at >= ${since} GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 6`,
    ]);
    const counts = (rows: { status: string; _count: number }[]) => Object.fromEntries(rows.map((r) => [r.status, r._count]));
    return {
      products: { DRAFT: 0, ACTIVE: 0, ARCHIVED: 0, ...counts(products), noPrice, noImage },
      orders: { NEW: 0, IN_PROGRESS: 0, COMPLETED: 0, CANCELLED: 0, ...counts(orders) },
      referrals: { NEW: 0, CONTACTED: 0, JOINED: 0, DISCARDED: 0, ...counts(referrals) },
      last30Days: { orders: last30, sold: sales._count, soldTotal: Number(sales._sum.total ?? 0), topProducts: top },
    };
  }

  @Get('audit')
  async audit(@Query(zod(Paging)) { page, pageSize }: z.output<typeof Paging>) {
    const [items, total] = await Promise.all([
      this.db.auditLog.findMany({ orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }), this.db.auditLog.count(),
    ]);
    const names = new Map((await this.db.user.findMany({ where: { id: { in: items.map((i) => i.actorId) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
    return { items: items.map((i) => ({ ...i, actorName: names.get(i.actorId) ?? 'Cuenta eliminada' })), total, page, pageSize };
  }
}

/** Quien pregunta por la salud no puede quedarse esperando: tardar también es estar mal. */
const answers = (check: Promise<unknown>) => Promise.race([check.then(() => true, () => false), new Promise<false>((r) => setTimeout(() => r(false), 1_500).unref())]);

@Controller('health') @Access('public')
class HealthController {
  constructor(private readonly db: PrismaService, @Inject(REDIS) private readonly redis: Redis) {}
  @Get('live') live() { return { ok: true }; }
  /** Sin base no se puede atender. Sin Redis sí, más lento: se informa pero no se saca de servicio. */
  @Get('ready')
  async ready() {
    const [database, redis] = await Promise.all([
      answers(this.db.$queryRaw`SELECT 1`), answers(this.redis.ping()),
    ]);
    if (!database) throw new ServiceUnavailableException({ statusCode: 503, database, redis });
    return { database, redis };
  }
}

@Module({ controllers: [BackofficeController, HealthController], providers: [{ provide: APP_INTERCEPTOR, useClass: AuditInterceptor }] })
export class BackofficeModule {}
