import type { OrderPeriod, TrendBy } from '@athenea/contracts';
import type { z } from 'zod';

/** Todo se cuenta en días de Colombia, que siempre va cinco horas detrás de UTC. */
const DAY = 86_400_000, COLOMBIA = 5 * 3_600_000;
const DAYS: Record<z.output<typeof OrderPeriod>, number> = { TODAY: 1, WEEK: 7, MONTH: 30 };
/** El primer instante de un periodo que termina hoy, en días completos. */
export const since = (period: keyof typeof DAYS, now = Date.now()) => new Date(Math.floor((now - COLOMBIA) / DAY) * DAY + COLOMBIA - (DAYS[period] - 1) * DAY);

export const TREND = { DAY: { unit: 'day', length: 30 }, WEEK: { unit: 'week', length: 12 }, MONTH: { unit: 'month', length: 12 } } as const;
/**
 * Las columnas del gráfico, de la más antigua a la de ahora, que va a medias. El periodo anterior se corta
 * en el mismo punto: así no se compara un mes que apenas empieza con uno entero.
 */
export function trendRange(by: z.output<typeof TrendBy>, now = Date.now()) {
  const { length } = TREND[by], today = new Date(Math.floor((now - COLOMBIA) / DAY) * DAY);
  const [y, m, d] = [today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()];
  const monday = d - ((today.getUTCDay() + 6) % 7);
  const starts = Array.from({ length }, (_, i) => { const back = length - 1 - i; return Date.UTC(y, by === 'MONTH' ? m - back : m, by === 'MONTH' ? 1 : by === 'WEEK' ? monday - back * 7 : d - back); });
  const before = (at: number) => { if (by !== 'MONTH') return new Date(at - length * (by === 'WEEK' ? 7 : 1) * DAY); const date = new Date(at); date.setUTCFullYear(date.getUTCFullYear() - 1); return date; };
  const from = starts[0]! + COLOMBIA;
  return { keys: starts.map((s) => new Date(s).toISOString().slice(0, 10)), from: new Date(from), previous: { from: before(from), to: before(now) } };
}
