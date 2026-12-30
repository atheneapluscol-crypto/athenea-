import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { LiveSessionCreate, LiveSessionUpdate } from '@athenea/contracts';
import type { z } from 'zod';
import { CacheService } from '../../platform/cache.service.js';
import { PrismaService } from '../../platform/prisma.service.js';

const DAY_MS = 86_400_000;
/** Lo que ya pasó sigue en el calendario del mes; más atrás no le sirve a nadie. */
const PAST_DAYS = 35;
const LIMIT = 200;

/** Las sesiones en línea del calendario. Van en el espacio de las capacitaciones: guardar una rehace esas páginas. */
@Injectable()
export class LiveService {
  constructor(private readonly db: PrismaService, private readonly cache: CacheService) {}

  listJson() {
    return this.cache.json('training', 'live', () => this.db.liveSession.findMany({
      where: { startsAt: { gte: new Date(Date.now() - PAST_DAYS * DAY_MS) } }, orderBy: [{ startsAt: 'asc' }, { id: 'asc' }], take: LIMIT, omit: { seriesId: true },
    }));
  }

  /** Las que vienen, por fecha; después las que ya pasaron, la más reciente primero. */
  async adminList() {
    const from = new Date(Date.now() - DAY_MS);
    const [next, past] = await Promise.all([
      this.db.liveSession.findMany({ where: { startsAt: { gte: from } }, orderBy: [{ startsAt: 'asc' }, { id: 'asc' }], take: LIMIT }),
      this.db.liveSession.findMany({ where: { startsAt: { lt: from } }, orderBy: [{ startsAt: 'desc' }, { id: 'desc' }], take: 50 }),
    ]);
    return [...next, ...past];
  }

  /** En Colombia no cambia la hora en el año: siete días después es la misma hora. */
  create({ weeks, ...data }: z.output<typeof LiveSessionCreate>) {
    const seriesId = weeks > 1 ? randomUUID() : null;
    return this.write(this.db.liveSession.createManyAndReturn({
      data: Array.from({ length: weeks }, (_, week) => ({ ...data, seriesId, startsAt: new Date(data.startsAt.getTime() + week * 7 * DAY_MS) })),
    }));
  }
  update(id: string, { following, ...data }: z.output<typeof LiveSessionUpdate>) {
    return this.write(this.db.$transaction(async (tx) => {
      // De a uno: dos cambios a la vez correrían la serie dos veces desde la misma fecha
      await tx.$executeRaw`SELECT 1 FROM live_sessions WHERE id = ${id}::uuid FOR UPDATE`;
      const { seriesId, startsAt } = await tx.liveSession.findUniqueOrThrow({ where: { id } });
      if (following && seriesId) {
        const { title, description, host, minutes, joinUrl } = data, shift = data.startsAt.getTime() - startsAt.getTime();
        await tx.$executeRaw`
          UPDATE live_sessions SET title = ${title}, description = ${description}, host = ${host}, minutes = ${minutes}, join_url = ${joinUrl}, starts_at = starts_at + ${shift} * interval '1 millisecond'
          WHERE series_id = ${seriesId}::uuid AND starts_at > ${startsAt} AND id <> ${id}::uuid`;
      }
      return tx.liveSession.update({ where: { id }, data });
    }));
  }
  async remove(id: string, following: boolean) {
    await this.write(this.db.$transaction(async (tx) => {
      const { seriesId, startsAt } = await tx.liveSession.delete({ where: { id } });
      if (following && seriesId) await tx.liveSession.deleteMany({ where: { seriesId, startsAt: { gt: startsAt } } });
    }));
  }

  private async write<T>(operation: Promise<T>): Promise<T> {
    const result = await operation;
    await this.cache.invalidate('training');
    return result;
  }
}
