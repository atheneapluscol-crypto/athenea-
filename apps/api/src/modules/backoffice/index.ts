import { Controller, Get, Headers, Inject, Injectable, Logger, Module, NotFoundException, Query, ServiceUnavailableException, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { HistoryQuery, LIVE_HEADER } from '@athenea/contracts';
import type { Redis } from 'ioredis';
import { mergeMap } from 'rxjs';
import { z } from 'zod';
import { CacheService, REDIS } from '../../platform/cache.service.js';
import { CONFIG, type ConfigValues } from '../../platform/config.js';
import { Access, zod, type Req } from '../../platform/http.js';
import { LiveBus } from '../../platform/live-bus.js';
import { PrismaService } from '../../platform/prisma.service.js';
import { readHistory, watch } from './history.js';
import { OrdersModule, OrdersService } from '../orders/index.js';

/** Anota qué cambió cada persona en el panel (ver history.ts) y les avisa a los demás que estén ahí. */
@Injectable()
class AuditInterceptor implements NestInterceptor {
  private readonly log = new Logger('Audit');
  constructor(private readonly db: PrismaService, private readonly live: LiveBus) {}
  async intercept(ctx: ExecutionContext, next: CallHandler) {
    const req = ctx.switchToHttp().getRequest<Req>();
    const path = req.url.split('?')[0]!;
    // Hablar con el asistente no cambia nada del catálogo
    if (req.method === 'GET' || !req.user || !path.startsWith('/admin/') || path.startsWith('/admin/assistant/talk')) return next.handle();
    const body = req.body;
    const fields = body && typeof body === 'object' && !Array.isArray(body) ? Object.keys(body).slice(0, 50) : [];
    const { id: actorId, name: actorName } = req.user, conn = req.headers[LIVE_HEADER];
    // Ni mirar el antes ni anotar el después pueden impedir un cambio: si fallan se avisa en el registro, no se le miente a la persona con un error
    const quiet = (e: unknown) => { this.log.error(e); return undefined; };
    const finish = await watch(this.db, req.method, path).catch(quiet);
    return next.handle().pipe(mergeMap(async (result: unknown) => {
      const told = await finish?.(result, body).catch(quiet);
      await this.db.auditLog.create({ data: { actorId, actorName, method: req.method, path, fields, ...told } }).catch(quiet);
      this.live.emit({ t: 'changed', path, by: actorName, conn: typeof conn === 'string' ? conn : null });
      return result;
    }));
  }
}

@Controller('admin') @Access('admin')
class BackofficeController {
  constructor(private readonly db: PrismaService, private readonly orders: OrdersService) {}

  /** Lo último primero, de a 30. `before`: el último que ya se tiene. */
  @Get('history') @Access('owner')
  history(@Query(zod(HistoryQuery)) query: z.output<typeof HistoryQuery>) { return readHistory(this.db, query); }

  @Get('dashboard')
  async dashboard() {
    const [products, noPrice, noImage, noReview, applicants, referrals, orders, supportPending, supportUnread] = await Promise.all([
      this.db.product.groupBy({ by: ['status'], _count: true }),
      this.db.product.count({ where: { status: { not: 'ARCHIVED' }, variants: { some: { price: null } } } }),
      this.db.product.count({ where: { status: { not: 'ARCHIVED' }, imageUrls: { isEmpty: true } } }),
      this.db.product.count({ where: { status: { not: 'ARCHIVED' }, reviewedAt: null } }),
      this.db.applicant.groupBy({ by: ['status'], _count: true }),
      this.db.referral.groupBy({ by: ['status'], _count: true }),
      this.orders.counts(),
      this.db.supportThread.count({ where: { status: { in: ['OPEN', 'WAITING'] }, lastSender: { not: '' } } }),
      this.db.supportThread.count({ where: { unreadAdmin: { gt: 0 } } }),
    ]);
    const counts = (rows: { status: string; _count: number }[]) => Object.fromEntries(rows.map((r) => [r.status, r._count]));
    const people = (rows: Parameters<typeof counts>[0]) => ({ NEW: 0, CONTACTED: 0, JOINED: 0, DISCARDED: 0, ...counts(rows) });
    return {
      products: { DRAFT: 0, ACTIVE: 0, ARCHIVED: 0, ...counts(products), noPrice, noImage, noReview },
      orders,
      applicants: people(applicants), referrals: people(referrals),
      support: { pending: supportPending, unread: supportUnread },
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
