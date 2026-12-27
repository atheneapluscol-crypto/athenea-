import type { OrderPeriod } from '@athenea/contracts';
import type { z } from 'zod';

const DAY = 86_400_000, COLOMBIA = 5 * 3_600_000;
const DAYS: Record<z.output<typeof OrderPeriod>, number> = { TODAY: 1, WEEK: 7, MONTH: 30 };
/** El primer instante de un periodo que termina hoy, en días completos de Colombia. */
export const since = (period: keyof typeof DAYS, now = Date.now()) => new Date(Math.floor((now - COLOMBIA) / DAY) * DAY + COLOMBIA - (DAYS[period] - 1) * DAY);
