import { Controller, Get, Headers, Inject, Injectable, Logger, Module, NotFoundException, Query, ServiceUnavailableException, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { LIVE_HEADER } from '@athenea/contracts';
import type { Redis } from 'ioredis';
import { mergeMap } from 'rxjs';
import { z } from 'zod';
import { CacheService, REDIS } from '../../platform/cache.service.js';
import { CONFIG, type ConfigValues } from '../../platform/config.js';
import { Access, zod, type Req } from '../../platform/http.js';
import { LiveBus } from '../../platform/live-bus.js';
import { PrismaService } from '../../platform/prisma.service.js';
import { OrdersModule, OrdersService } from '../orders/index.js';

/** Registra qué se cambió en el panel, para que quien desarrolla pueda rastrear un problema: no se ve en el panel. Guarda los nombres de los campos, nunca sus valores. A los demás que estén en el panel les avisa que algo cambió. */
@Injectable()
class AuditInterceptor implements NestInterceptor {
  private readonly log = new Logger('Audit');
  constructor(private readonly db: PrismaService, private readonly live: LiveBus) {}
  intercept(ctx: ExecutionContext, next: CallHandler) {
    const req = ctx.switchToHttp().getRequest<Req>();
    const path = req.url.split('?')[0]!;
    if (req.method === 'GET' || !req.user || !path.startsWith('/admin/')) return next.handle();
    const body = req.body;
    const fields = body && typeof body === 'object' && !Array.isArray(body) ? Object.keys(body).slice(0, 50) : [];
    const actorId = req.user.id, by = req.user.name, conn = req.headers[LIVE_HEADER];
    return next.handle().pipe(mergeMap(async (result: unknown) => {
      // El cambio ya se guardó: si falla la auditoría se avisa, no se le miente al usuario con un error
      await this.db.auditLog.create({ data: { actorId, method: req.method, path, fields } }).catch((e) => this.log.error(e));
      this.live.emit({ t: 'changed', path, by, conn: typeof conn === 'string' ? conn : null });
      return result;
    }));
  }
}

@Controller('admin') @Access('admin')
class BackofficeController {
  constructor(private readonly db: PrismaService, private readonly orders: OrdersService) {}

  @Get('dashboard')
  async dashboard() {
    const [products, noPrice, noImage, noReview, applicants, referrals, orders] = await Promise.all([
      this.db.product.groupBy({ by: ['status'], _count: true }),
      this.db.product.count({ where: { status: { not: 'ARCHIVED' }, variants: { some: { price: null } } } }),
      this.db.product.count({ where: { status: { not: 'ARCHIVED' }, imageUrls: { isEmpty: true } } }),
      this.db.product.count({ where: { status: { not: 'ARCHIVED' }, reviewedAt: null } }),
      this.db.applicant.groupBy({ by: ['status'], _count: true }),
      this.db.referral.groupBy({ by: ['status'], _count: true }),
      this.orders.counts(),
    ]);
    const counts = (rows: { status: string; _count: number }[]) => Object.fromEntries(rows.map((r) => [r.status, r._count]));
    const people = (rows: Parameters<typeof counts>[0]) => ({ NEW: 0, CONTACTED: 0, JOINED: 0, DISCARDED: 0, ...counts(rows) });
    return {
      products: { DRAFT: 0, ACTIVE: 0, ARCHIVED: 0, ...counts(products), noPrice, noImage, noReview },
      orders,
      applicants: people(applicants), referrals: people(referrals),
    };
  }
}

/** Lo que la web pregunta cada pocos segundos: qué páginas guardadas ya no sirven. Solo para ella. */
@Controller('cambios') @Access('public')
class ChangesController {
  constructor(private readonly cache: CacheService, @Inject(CONFIG) private readonly config: ConfigValues) {}
  @Get() changes(@Headers('x-web-key') key: string | undefined, @Query('desde', zod(z.coerce.number().int().min(0).default(0))) since: number) {
    if (!this.config.WEB_SERVER_KEY || key !== this.config.WEB_SERVER_KEY) throw new NotFoundException('No encontrado');
    return this.cache.changes(since);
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

@Module({ imports: [OrdersModule], controllers: [BackofficeController, ChangesController, HealthController], providers: [{ provide: APP_INTERCEPTOR, useClass: AuditInterceptor }] })
export class BackofficeModule {}
