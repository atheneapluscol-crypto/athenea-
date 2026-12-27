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
    if (req.method === 'GET' || req.user?.role !== 'ADMIN' || !path.startsWith('/admin/')) return next.handle();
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
    const [products, orders, distributors, newDistributors, lessonsCompleted, sales] = await Promise.all([
      this.db.product.groupBy({ by: ['status'], _count: true }),
      this.db.order.groupBy({ by: ['status'], _count: true }),
      this.db.user.count({ where: { role: 'DISTRIBUTOR' } }),
      this.db.user.count({ where: { role: 'DISTRIBUTOR', createdAt: { gte: since } } }),
      this.db.lessonProgress.count({ where: { completedAt: { gte: since } } }),
      this.db.order.aggregate({ where: { status: 'COMPLETED', createdAt: { gte: since } }, _sum: { total: true } }),
    ]);
    const counts = (rows: { status: string; _count: number }[]) => Object.fromEntries(rows.map((r) => [r.status, r._count]));
    return { products: counts(products), orders: counts(orders), distributors, last30Days: { newDistributors, lessonsCompleted, completedSales: Number(sales._sum.total ?? 0) } };
  }

  @Get('audit')
  async audit(@Query(zod(Paging)) { page, pageSize }: z.output<typeof Paging>) {
    const [items, total] = await Promise.all([
      this.db.auditLog.findMany({ orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }), this.db.auditLog.count(),
    ]);
    return { items, total, page, pageSize };
  }
}

@Controller('health') @Access('public')
class HealthController {
  constructor(private readonly db: PrismaService, @Inject(REDIS) private readonly redis: Redis) {}
  @Get('live') live() { return { ok: true }; }
  /** Sin base no se puede atender. Sin Redis sí, más lento: se informa pero no se saca de servicio. */
  @Get('ready')
  async ready() {
    const [database, redis] = await Promise.all([
      this.db.$queryRaw`SELECT 1`.then(() => true, () => false), this.redis.ping().then(() => true, () => false),
    ]);
    if (!database) throw new ServiceUnavailableException({ statusCode: 503, database, redis });
    return { database, redis };
  }
}

@Module({ controllers: [BackofficeController, HealthController], providers: [{ provide: APP_INTERCEPTOR, useClass: AuditInterceptor }] })
export class BackofficeModule {}
