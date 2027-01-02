import type { OrderStatus, SupportMessage, SupportOrder, SupportStatus } from '@athenea/contracts';
import { dayKey } from './live';

export const ORDER_STATUS_META: Record<OrderStatus, { label: string; tone: string }> = {
  PENDING: { label: 'Recibido', tone: 'bg-wash text-ink border-line-strong' },
  CONFIRMED: { label: 'Confirmado', tone: 'bg-brand-wash text-brand border-brand/25' },
  IN_PROGRESS: { label: 'En proceso', tone: 'bg-warn-wash text-warn border-warn/25' },
  COMPLETED: { label: 'Licencia activa', tone: 'bg-ok-wash text-ok border-ok/25' },
  CANCELLED: { label: 'Cancelado', tone: 'bg-bad-wash text-bad border-bad/25' },
};

export const SUPPORT_STATUS_META: Record<SupportStatus, { label: string; tone: string }> = {
  OPEN: { label: 'Abierta', tone: 'bg-wash text-ink border-line-strong' },
  WAITING: { label: 'Esperando', tone: 'bg-warn-wash text-warn border-warn/25' },
  IN_PROGRESS: { label: 'En atención', tone: 'bg-brand-wash text-brand border-brand/25' },
  RESOLVED: { label: 'Resuelta', tone: 'bg-ok-wash text-ok border-ok/25' },
};

export const isActiveLicense = (order: Pick<SupportOrder, 'status'>) => order.status === 'COMPLETED';

/** Quita el encabezado repetido en avisos de pedido para que el código y el estado no salgan dos veces. */
export function cleanSystemText(message: SupportMessage): string {
  const raw = message.text.trim();
  if (!message.meta.orderCode) return raw;
  const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines[0]?.toLowerCase().startsWith(`actualización del pedido ${message.meta.orderCode.toLowerCase()}`)) {
    return lines.slice(1).join('\n');
  }
  return raw;
}

/** Indica si conviene abrir un separador de día antes del mensaje actual. */
export const startsNewDay = (messages: SupportMessage[], index: number) =>
  index === 0 || dayKey(messages[index - 1]!.at) !== dayKey(messages[index]!.at);

/** Evita repetir nombre/hora cuando el mismo remitente encadena mensajes en el mismo minuto. */
export function sameTurn(messages: SupportMessage[], index: number): boolean {
  if (index === 0) return false;
  const prev = messages[index - 1]!;
  const cur = messages[index]!;
  if (prev.sender === 'SYSTEM' || cur.sender === 'SYSTEM') return false;
  if (prev.sender !== cur.sender || prev.authorName !== cur.authorName) return false;
  return dayKey(prev.at) === dayKey(cur.at) && Math.abs(Date.parse(cur.at) - Date.parse(prev.at)) < 5 * 60_000;
}

/** Este navegador tiene una conversación abierta: solo entonces vale la pena preguntar si ya le contestaron. */
const CHAT = 'athenea-chat';
export const hasChat = () => { try { return localStorage.getItem(CHAT) !== null; } catch { return false; } };
export const keepChat = (on: boolean) => { try { if (on) localStorage.setItem(CHAT, '1'); else localStorage.removeItem(CHAT); } catch { /* Sin memoria no se avisa; el chat funciona igual */ } };
