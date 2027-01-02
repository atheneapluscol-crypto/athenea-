import type { OrderStatus, SupportMessage } from '@athenea/contracts';
import { dayKey } from './live';

export const ORDER_STATUS_META: Record<OrderStatus, { label: string; tone: string }> = {
  PENDING: { label: 'Recibido', tone: 'bg-ink/6 text-ink' },
  CONFIRMED: { label: 'Confirmado', tone: 'bg-brand-wash text-brand' },
  IN_PROGRESS: { label: 'En proceso', tone: 'bg-warn-wash text-warn' },
  COMPLETED: { label: 'Entregado', tone: 'bg-ok-wash text-ok' },
  CANCELLED: { label: 'Cancelado', tone: 'bg-bad-wash text-bad' },
};
export const isOpenOrder = ({ status }: { status: OrderStatus }) => status !== 'COMPLETED' && status !== 'CANCELLED';

/** Lo que dice un aviso de pedido además del código y el estado, que ya salen aparte. */
export function noticeNote({ text, meta }: SupportMessage): string {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  return (meta.orderCode && lines[0]?.toLowerCase().startsWith(`actualización del pedido ${meta.orderCode.toLowerCase()}`) ? lines.slice(1) : lines).join('\n');
}

/** Lo nuevo sobre lo que ya había, sin repetir y en orden. */
export function mergeMessages(known: SupportMessage[], next: SupportMessage[]) {
  if (!next.length) return known;
  const all = new Map([...known, ...next].map((m) => [m.id, m]));
  return [...all.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}

const quiet = ({ sender }: SupportMessage) => sender === 'SYSTEM' || sender === 'BOT';
export const startsNewDay = (messages: SupportMessage[], i: number) => i === 0 || dayKey(messages[i - 1]!.at) !== dayKey(messages[i]!.at);
/** Quien ya venía escribiendo sigue: no se repiten su nombre ni la hora. */
export function sameTurn(messages: SupportMessage[], i: number): boolean {
  const before = messages[i - 1], now = messages[i];
  return !!before && !!now && !quiet(before) && !quiet(now) && before.sender === now.sender && before.authorName === now.authorName && !startsNewDay(messages, i) && Date.parse(now.at) - Date.parse(before.at) < 5 * 60_000;
}

const SECRET = /^(usuario|user|correo|e-?mail|cuenta|clave|contraseña|password|pin|perfil|c[oó]digo|licencia|serial)\s*:\s*(\S.*)$/i;
export type Line = { kind: 'text'; text: string } | { kind: 'secret'; label: string; value: string };
/** El mensaje por partes: los datos de acceso («Clave: x») van aparte, para copiarlos sin equivocarse. */
export function readLines(text: string): Line[] {
  const parts: Line[] = [];
  for (const raw of text.trim().split('\n')) {
    const found = SECRET.exec(raw.trim()), last = parts.at(-1);
    if (found) parts.push({ kind: 'secret', label: found[1]!, value: found[2]!.trim() });
    else if (last?.kind === 'text') last.text += `\n${raw}`;
    else if (raw.trim()) parts.push({ kind: 'text', text: raw });
  }
  return parts;
}

/** Este navegador tiene una conversación abierta: solo entonces vale la pena preguntar si ya le contestaron. */
const CHAT = 'athenea-chat';
export const hasChat = () => { try { return localStorage.getItem(CHAT) !== null; } catch { return false; } };
export const keepChat = (on: boolean) => { try { if (on) localStorage.setItem(CHAT, '1'); else localStorage.removeItem(CHAT); } catch { /* Sin memoria no se avisa; el chat funciona igual */ } };
