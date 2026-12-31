import { later } from './copy';
import { dayKey, longDate } from './live';

/** Con puntos: 12500 -> "12.500". A mano y no con `Intl`, que en un celular cuesta más que toda la tarjeta. */
export const count = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.');
/** El espacio es fijo: el signo nunca queda en un renglón y el número en otro. */
export const cop = (n: number) => `$\u00a0${count(n)}`;
export const price = (n: number | null) => (n === null ? 'Consultar' : cop(n));
export const priceRange = (min: number | null, max: number | null) =>
  min === null ? 'Consultar' : max === null || min === max ? cop(min) : `${cop(min)} a ${cop(max)}`;

/** "$ 8.000" -> 8000. Vacío es null, es decir, "Consultar". */
export const parseCop = (text: string) => { const digits = text.replace(/\D/g, ''); return digits ? Number(digits) : null; };
export const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;

const fullDate = later(() => new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }));
const relative = later(() => new Intl.RelativeTimeFormat('es-CO', { numeric: 'auto' }));
export const dateTime = (iso: string) => fullDate().format(new Date(iso));
export function ago(iso: string, now = Date.now()) {
  const minutes = Math.round((new Date(iso).getTime() - now) / 60_000);
  if (Math.abs(minutes) < 1) return 'ahora';
  if (Math.abs(minutes) < 60) return relative().format(minutes, 'minute');
  if (Math.abs(minutes) < 60 * 24) return relative().format(Math.round(minutes / 60), 'hour');
  if (Math.abs(minutes) < 60 * 24 * 7) return relative().format(Math.round(minutes / 1440), 'day');
  return dateTime(iso);
}

const clock = later(() => new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' }));
export const timeOfDay = (iso: string) => clock().format(new Date(iso));
/** El día de algo que ya pasó, como título de un grupo: Hoy, Ayer o la fecha. */
export function pastDay(iso: string, now = Date.now()) {
  const day = dayKey(iso);
  if (day === dayKey(now)) return 'Hoy';
  if (day === dayKey(now - 86_400_000)) return 'Ayer';
  return `${longDate(iso)}${day.slice(0, 4) === dayKey(now).slice(0, 4) ? '' : ` de ${day.slice(0, 4)}`}`;
}

/** Lo que gana quien presenta a alguien, por cada venta de telecomunicaciones (hogar o empresas) de esa persona. Lo dicen también las preguntas (`contenido.ts`). */
export const REFERRAL_BONUS = cop(10_000);
