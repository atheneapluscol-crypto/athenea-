import type { OrderStatus } from '@athenea/contracts';
import { CONTENT } from '@athenea/contracts/contenido';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: 'Recibido',
  CONFIRMED: 'Confirmado',
  IN_PROGRESS: 'En proceso',
  COMPLETED: 'Completado',
  CANCELLED: 'Cancelado',
};

const HOURS_COOLDOWN_MS = 6 * 60 * 60_000;

const formatHour = (hhmm: string) => {
  const [rawH = '0', rawM = '00'] = hhmm.split(':');
  const h = Number(rawH);
  const period = h >= 12 ? 'p. m.' : 'a. m.';
  const hour12 = h % 12 || 12;
  return rawM === '00' ? `${hour12} ${period}` : `${hour12}:${rawM} ${period}`;
};

/** Horario real tomado de `CONTENT.contact.hours` para que nunca quede desfasado. */
export function businessHoursMessage(): string {
  const { monday, saturday } = CONTENT.contact.hours;
  return `Horario de atención: lunes a viernes de ${formatHour(monday.from)} a ${formatHour(monday.to)}, y sábado y domingo de ${formatHour(saturday.from)} a ${formatHour(saturday.to)} (hora Colombia). Tu mensaje quedó registrado y un asesor te responderá por aquí.`;
}

export interface AutoReplyResult {
  text: string;
  needsHuman: boolean;
}

/**
 * Única respuesta automática del chat: el horario de atención.
 * No interrumpe cuando un asesor ya atiende (`activeHuman`) ni se repite antes de 6 horas.
 */
export function buildAutoReply(context: {
  activeHuman: boolean;
  recentBotReplyAt: Date | null;
  now?: Date;
}): AutoReplyResult | null {
  if (context.activeHuman) return null;
  const nowMs = (context.now ?? new Date()).getTime();
  if (context.recentBotReplyAt && nowMs - context.recentBotReplyAt.getTime() < HOURS_COOLDOWN_MS) {
    return null;
  }
  return {
    text: businessHoursMessage(),
    needsHuman: true,
  };
}

const READY_RE = /(?<!sin )\blicencia\s+(?:ya\s+)?(?:est[aá]\s+|qued[oó]\s+)?(?:activada|activa|entregada|lista|asignada)\b/i;
/** Con el dato detrás de los dos puntos: «¿me confirmas tu correo?» o «clave:» a secas no entregan nada. */
const SECRET_RE = /\b(?:contrase[nñ]a|clave|pin|token|c[oó]digo\s+de\s+activaci[oó]n)[ \t]*:[ \t]*[^\s?¿]{3,}/i;

/** Detecta cuando un asesor entrega una licencia o credenciales dentro del chat. Una pregunta nunca cuenta. */
export const detectLicenseDelivery = (text: string) => SECRET_RE.test(text) || text.split(/(?<=[.!?\n])/).some((part) => READY_RE.test(part) && !/[¿?]/.test(part));
