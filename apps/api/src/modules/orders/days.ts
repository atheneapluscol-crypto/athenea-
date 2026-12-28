import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../platform/prisma.service.js';
import { DAY, dayOf, startOfDay } from './periods.js';

const HOUR = 3_600_000;

/** Las consultas entre dos momentos, contadas por día: en total, por producto y por línea de negocio. Dos variantes de lo mismo en una consulta cuentan una vez. */
const tally = (from: Date, to: Date) => Prisma.sql`
  WITH RECURSIVE tree AS (
    SELECT id, id AS line FROM categories WHERE parent_id IS NULL
    UNION ALL SELECT c.id, t.line FROM categories c JOIN tree t ON c.parent_id = t.id
  ), asked AS (
    SELECT o.id, (o.created_at AT TIME ZONE 'America/Bogota')::date AS day, i.product_name AS product, COALESCE(t.line::text, '') AS line
    FROM orders o JOIN order_items i ON i.order_id = o.id
    LEFT JOIN variants v ON v.id = i.variant_id LEFT JOIN products p ON p.id = v.product_id LEFT JOIN tree t ON t.id = p.category_id
    WHERE o.created_at >= ${from} AND o.created_at < ${to}
  )
  SELECT 'total' AS kind, day, '' AS name, count(DISTINCT id)::int AS count FROM asked GROUP BY day
  UNION ALL SELECT 'product', day, product, count(DISTINCT id)::int FROM asked GROUP BY day, product
  UNION ALL SELECT 'line', day, line, count(DISTINCT id)::int FROM asked GROUP BY day, line`;

/** Hasta cuándo está contado: de aquí en adelante hay que contar al momento. */
export async function countedUntil(db: PrismaService): Promise<Date | null> {
  const [row] = await db.$queryRaw<{ until: Date | null }[]>`SELECT (max(day) + 1)::timestamp AT TIME ZONE 'America/Bogota' AS until FROM order_days WHERE kind = 'total'`;
  return row!.until;
}

/**
 * Lo mismo, en cualquier periodo y con cualquier cantidad de historia: los días que ya terminaron salen contados de
 * `order_days`, y solo lo que va desde entonces se cuenta ahora. `from` es el comienzo de un día.
 */
export function tallied(until: Date | null, from: Date, to = new Date(Date.now() + DAY)) {
  const edge = new Date(Math.max(from.getTime(), Math.min((until ?? from).getTime(), startOfDay(to.getTime()).getTime())));
  return Prisma.sql`(
    SELECT kind, day, name, count FROM order_days WHERE day >= ${dayOf(from)}::date AND day < ${dayOf(edge)}::date
    UNION ALL (${tally(edge, to)})) days`;
}

/** En el proceso de tareas: cuenta los días que ya terminaron. Una consulta no cambia después, así que cada día se cuenta una vez. */
@Injectable()
export class DaysCounter implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger(DaysCounter.name);
  private timer?: NodeJS.Timeout;
  constructor(private readonly db: PrismaService) {}
  onApplicationBootstrap() {
    const run = () => void this.run().catch((error) => this.log.error(error));
    run();
    this.timer = setInterval(run, HOUR);
  }
  onModuleDestroy() { clearInterval(this.timer); }

  async run(now = Date.now()) {
    // Con una hora de margen: la consulta de las 11:59 pudo quedar guardándose
    const end = startOfDay(now - HOUR);
    let from = await countedUntil(this.db) ?? await this.first();
    while (from && from < end) {
      const to = new Date(from.getTime() + DAY);
      // Un día sin consultas también queda anotado: así se sabe hasta dónde va la cuenta. Dos procesos a la vez anotan lo mismo
      await this.db.$executeRaw`
        INSERT INTO order_days (kind, day, name, count) ${tally(from, to)}
        UNION ALL SELECT 'total', ${dayOf(from)}::date, '', 0 WHERE NOT EXISTS (SELECT FROM orders WHERE created_at >= ${from} AND created_at < ${to})
        ON CONFLICT DO NOTHING`;
      from = to;
    }
  }

  private async first() {
    const order = await this.db.order.findFirst({ orderBy: { createdAt: 'asc' }, select: { createdAt: true } });
    return order && startOfDay(order.createdAt.getTime());
  }
}
