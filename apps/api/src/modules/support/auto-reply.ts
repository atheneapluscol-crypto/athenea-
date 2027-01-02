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

/** Recibido, y cuándo le contestan: con el horario de `CONTENT.contact.hours` y la hora de Colombia, que es siempre UTC-5. */
export function receivedMessage(now = new Date()): string {
  const local = new Date(now.getTime() - 5 * 3_600_000), today = local.getUTCDay(), time = local.toISOString().slice(11, 16);
  const got = 'Recibimos tu mensaje.', later = 'y te contestamos por aquí.';
  for (let i = 0; i <= 7; i++) {
    const day = (today + i) % 7, { open, from, to } = CONTENT.contact.hours[DAYS[day]!];
    if (!open || (i === 0 && time >= to)) continue;
    if (i === 0 && time >= from) break;
    return `${got} Abrimos ${['hoy', `mañana ${NAMES[day]!}`][i] ?? `el ${NAMES[day]!}`} a las ${formatHour(from)} ${later}`;
  }
  return `${got} Un asesor te contesta por aquí.`;
}

/** Única respuesta automática del chat. Calla si un asesor escribió hace poco, y no se repite antes de 6 horas. */
export function buildAutoReply({ advisorAt, recentBotReplyAt, now = new Date() }: { advisorAt: Date | null; recentBotReplyAt: Date | null; now?: Date }): string | null {
  const recent = (at: Date | null) => at !== null && now.getTime() - at.getTime() < QUIET_MS;
  return recent(advisorAt) || recent(recentBotReplyAt) ? null : receivedMessage(now);
}

const READY_RE = /(?<!sin )\blicencia\s+(?:ya\s+)?(?:est[aá]\s+|qued[oó]\s+)?(?:activada|activa|entregada|lista|asignada)\b/i;
/** Con el dato detrás de los dos puntos: «¿me confirmas tu correo?» o «clave:» a secas no entregan nada. */
const SECRET_RE = /\b(?:contrase[nñ]a|clave|pin|token|c[oó]digo\s+de\s+activaci[oó]n)[ \t]*:[ \t]*[^\s?¿]{3,}/i;

/** Detecta cuando un asesor entrega una licencia o credenciales dentro del chat. Una pregunta nunca cuenta. */
export const detectLicenseDelivery = (text: string) => SECRET_RE.test(text) || text.split(/(?<=[.!?\n])/).some((part) => READY_RE.test(part) && !/[¿?]/.test(part));
