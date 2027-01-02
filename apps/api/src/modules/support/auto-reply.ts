import type { OrderStatus } from '@athenea/contracts';
import { CONTENT } from '@athenea/contracts/contenido';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: 'Recibido',
  CONFIRMED: 'Confirmado',
  IN_PROGRESS: 'En proceso',
  COMPLETED: 'Entregado',
  CANCELLED: 'Cancelado',
};

const QUIET_MS = 6 * 60 * 60_000;
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;
const NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const formatHour = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return `${h === 12 || h === 0 ? 12 : h % 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h >= 12 ? 'p. m.' : 'a. m.'}`;
};

/** La hora de Colombia, que es siempre UTC-5, leída con `getUTC…`. */
const local = (now: Date) => new Date(now.getTime() - 5 * 3_600_000);
const hoursOf = (day: number) => CONTENT.contact.hours[DAYS[day % 7]!];

/** Desde cuándo está cerrado, según `CONTENT.contact.hours`; `null` si están atendiendo. */
export function closedSince(now: Date): Date | null {
  const here = local(now), today = here.getUTCDay(), time = here.toISOString().slice(11, 16);
  for (let i = 0; i <= 7; i++) {
    const { open, from, to } = hoursOf(today + 7 - i);
    if (!open || (i === 0 && time < from)) continue;
    if (i === 0 && time < to) return null;
    return new Date(`${new Date(here.getTime() - i * 86_400_000).toISOString().slice(0, 10)}T${to}:00-05:00`);
  }
  return new Date(0);
}

/** Recibido, y quién le contesta; fuera de horario, cuándo lo atienden. */
export function receivedMessage(now = new Date()): string {
  const got = 'Recibimos tu mensaje.';
  if (!closedSince(now)) return `${got} Un asesor te contesta por aquí.`;
  const here = local(now), today = here.getUTCDay(), time = here.toISOString().slice(11, 16), closed = `${got} En este momento estamos fuera del horario de atención.`;
  for (let i = 0; i <= 7; i++) {
    const { open, from } = hoursOf(today + i), name = NAMES[(today + i) % 7]!;
    if (open && (i > 0 || time < from)) return `${closed} Te atendemos ${['hoy', `mañana ${name}`][i] ?? `el ${name}`} desde las ${formatHour(from)}, por aquí mismo.`;
  }
  return closed;
}

/** Única respuesta automática del chat. Calla si un asesor escribió hace poco y no se repite antes de 6 horas; pero lo de antes de cerrar no cuenta: quien escribe fuera de horario siempre lo sabe, una vez. */
export function buildAutoReply({ advisorAt, recentBotReplyAt, now = new Date() }: { advisorAt: Date | null; recentBotReplyAt: Date | null; now?: Date }): string | null {
  const closed = closedSince(now), since = Math.max(now.getTime() - QUIET_MS, closed?.getTime() ?? 0);
  const told = recentBotReplyAt !== null && recentBotReplyAt.getTime() > (closed?.getTime() ?? since);
  return told || (advisorAt !== null && advisorAt.getTime() > since) ? null : receivedMessage(now);
}

const READY_RE = /(?<!sin )\blicencia\s+(?:ya\s+)?(?:est[aá]\s+|qued[oó]\s+)?(?:activada|activa|entregada|lista|asignada)\b/i;
/** Con el dato detrás de los dos puntos: «¿me confirmas tu correo?» o «clave:» a secas no entregan nada. */
const SECRET_RE = /\b(?:contrase[nñ]a|clave|pin|token|c[oó]digo\s+de\s+activaci[oó]n)[ \t]*:[ \t]*[^\s?¿]{3,}/i;

/** Detecta cuando un asesor entrega una licencia o credenciales dentro del chat. Una pregunta nunca cuenta. */
export const detectLicenseDelivery = (text: string) => SECRET_RE.test(text) || text.split(/(?<=[.!?\n])/).some((part) => READY_RE.test(part) && !/[¿?]/.test(part));
