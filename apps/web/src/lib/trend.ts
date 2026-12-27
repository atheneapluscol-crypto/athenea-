import type { Trend, TrendBy } from '@athenea/contracts';
import type { z } from 'zod';
import { count } from './format';
import { dateParts } from './live';

export type By = z.infer<typeof TrendBy>;
export const RANGES: Record<By, { label: string; before: string }> = {
  DAY: { label: '30 días', before: 'los 30 días anteriores' }, WEEK: { label: '12 semanas', before: 'las 12 semanas anteriores' }, MONTH: { label: '12 meses', before: 'los 12 meses anteriores' },
};
const DAY = 86_400_000;
const at = (from: string) => Date.parse(`${from}T12:00:00Z`);

/** El nombre completo de una columna: "sábado 26 de diciembre", "semana del 21 al 27 de diciembre", "diciembre de 2026". */
export function columnName(by: By, from: string): string {
  const { day, weekday, month } = dateParts(at(from));
  if (by === 'DAY') return `${weekday} ${day} de ${month}`;
  if (by === 'MONTH') return `${month} de ${from.slice(0, 4)}`;
  const end = dateParts(at(from) + 6 * DAY);
  return `semana del ${day}${end.month === month ? '' : ` de ${month}`} al ${end.day} de ${end.month}`;
}
/** El nombre corto, para el eje. */
export function columnTick(by: By, from: string): string {
  const { day, month } = dateParts(at(from));
  return by === 'MONTH' ? month.slice(0, 3) : `${day} ${month.slice(0, 3)}`;
}

/** Hasta dónde llega el eje: números redondos, y nunca fracciones de consulta. */
export function scale(peak: number): { max: number; ticks: number[] } {
  const rough = Math.max(1, peak / 4), power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough)!;
  const steps = Math.max(1, Math.ceil(peak / step));
  return { max: step * steps, ticks: Array.from({ length: steps + 1 }, (_, i) => i * step) };
}

/** Contra el periodo anterior. Sin nada antes no hay con qué comparar. */
export function compare({ total, previous }: Pick<Trend, 'total' | 'previous'>, by: By): { up: boolean | null; text: string } | null {
  if (!previous) return null;
  const change = Math.round(((total - previous) / previous) * 100);
  // Contra casi nada, el porcentaje asusta y no dice nada
  if (change > 300) return { up: null, text: `${count(previous)} en ${RANGES[by].before}` };
  return change ? { up: change > 0, text: `${count(Math.abs(change))} % ${change > 0 ? 'más' : 'menos'} que en ${RANGES[by].before}` } : { up: null, text: `Igual que en ${RANGES[by].before}` };
}
/** La columna más alta. Con un empate, la más reciente. */
export const best = (points: Trend['points']) => points.reduce<Trend['points'][number] | undefined>((top, p) => (p.count > 0 && p.count >= (top?.count ?? 0) ? p : top), undefined);
