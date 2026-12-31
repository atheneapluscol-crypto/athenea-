/** Las cuentas de las guías interactivas, aparte de lo que se ve. */
import type { Blank, Guide, Step } from '@/guides';
import { later } from './copy';

const DAY = 86_400_000;
const bogota = later(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }));
const spoken = later(() => new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }));
/** "viernes 8 de enero", sin la coma que le pone el navegador. */
export const dayName = (day: Date) => spoken().format(day).replace(',', '');

/** Los 14 días de esta semana y la próxima, desde el lunes, en hora de Colombia. `today`: cuál es hoy. */
export function twoWeeks(now: Date): { days: Date[]; today: number } {
  const today = new Date(`${bogota().format(now)}T00:00:00Z`), at = (today.getUTCDay() + 6) % 7;
  return { days: Array.from({ length: 14 }, (_, i) => new Date(today.getTime() + (i - at) * DAY)), today: at };
}
/** Lo que se factura de lunes a domingo se paga el viernes de la semana siguiente. */
export const PAY_AT = 11;

/** De cuánto a cuánto se puede mover el precio, y en qué precio empieza. */
export function priceRange(cost: number): { min: number; max: number; step: number; start: number } {
  // Empieza en una ganancia creíble: una vez y media lo que cuesta, sin pasar de $20.000
  const step = cost < 20_000 ? 500 : 1_000, round = (n: number) => Math.round(n / step) * step;
  return { min: cost, max: round(cost * 3), step, start: round(cost + Math.min(cost * 1.5, 20_000)) };
}

/** El mensaje partido en pedazos: los fijos y los que salen de lo que se llenó. */
export function fill(message: string, blanks: Blank[], values: Record<string, string>): { text: string; blank?: string; missing?: boolean }[] {
  return message.split(/(\{\w+\})/).filter(Boolean).map((part) => {
    const blank = blanks.find((b) => part === `{${b.id}}`);
    if (!blank) return { text: part };
    const value = values[blank.id]?.trim();
    return value ? { text: value, blank: blank.id } : blank.optional ? { text: 'ninguno', blank: blank.id } : { text: blank.options ? blank.placeholder : blank.label.toLowerCase(), blank: blank.id, missing: true };
  });
}
export const missing = (blanks: Blank[], values: Record<string, string>) => blanks.filter((b) => !b.optional && !values[b.id]?.trim()).map((b) => b.id);

/** El paso que dice la dirección: `#paso-2`. 0 es la portada, y uno más que los pasos, el final. */
export const stepAt = (hash: string, { steps }: Pick<Guide, 'steps'>) => { const n = Number(/^#paso-(\d+)$/.exec(hash)?.[1] ?? 0); return n <= steps.length + 1 ? n : 0; };

/** Dónde se ve en video cada paso, si ese video sigue publicado. */
export const seenIn = (steps: Step[], courses: { slug: string; lessons: { id: string; title: string; kind: string }[] }[]): (string | null)[] => steps.map(({ video }) => {
  for (const { slug, lessons } of video ? courses : []) { const lesson = lessons.find((l) => l.kind === 'video' && l.title === video!.title); if (lesson) return `/capacitaciones/${slug}/${lesson.id}#t=${video!.at}`; }
  return null;
});
/** El segundo desde el que se pidió ver un video: `#t=100`. */
export const startAt = (hash: string) => Number(/^#t=(\d{1,5})$/.exec(hash)?.[1] ?? 0);
