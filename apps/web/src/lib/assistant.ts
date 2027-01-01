'use client';
import type { ChatInput, ChatMessage, ChatPiece, SupplyChange, SupplyDecision, SupplyDone, SupplyKind, SupplyOverview } from '@athenea/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { toast } from 'sonner';
import { api, ApiError } from './api';
import { count } from './format';
import { INCOMING } from './hooks';

/** Cómo se dice cada clase de cambio, y qué pasa en la página al aprobarla. */
export const KINDS: Record<SupplyKind, { one: string; many: string; does: string }> = {
  gone: { one: 'ya no está en Dropi', many: 'ya no están en Dropi', does: 'Se ocultan de la página, no se borran. Si vuelven, te aviso.' },
  sold_out: { one: 'se agotó', many: 'se agotaron', does: 'Quedan marcados como agotados.' },
  price: { one: 'cambió de precio', many: 'cambiaron de precio', does: 'Quedan con el precio nuevo.' },
  moved: { one: 'cambió de proveedor o de bodega', many: 'cambiaron de proveedor o de bodega', does: 'Se corrige de dónde salen. En la página no se nota.' },
  renamed: { one: 'cambió de nombre', many: 'cambiaron de nombre', does: 'Quedan con el nombre nuevo.' },
  back: { one: 'volvió', many: 'volvieron', does: 'Se muestran otra vez.' },
  new: { one: 'es nuevo y no lo tenemos', many: 'son nuevos y no los tenemos', does: 'Entran a la Tienda, todavía sin foto.' },
};
export const say = (kind: SupplyKind, n: number) => `${count(n)} ${KINDS[kind][n === 1 ? 'one' : 'many']}`;

export const useSupply = () => useQuery({ queryKey: ['assistant'], queryFn: () => api<SupplyOverview>('/admin/assistant'), refetchInterval: INCOMING * 4 });
export type Changes = { items: SupplyChange[]; total: number };

/** Después de decidir cambia casi todo el panel: el catálogo, los totales y el historial. */
export function useDecide() {
  const client = useQueryClient(), again = () => client.invalidateQueries({ predicate: ({ queryKey: [what] }) => what !== 'me' });
  const failed = (error: Error) => { toast.error(error.message); if (error instanceof ApiError && error.status === 409) void again(); };
  const decide = useMutation({ mutationKey: ['assistant'], mutationFn: (body: z.input<typeof SupplyDecision>) => api<SupplyDone>('/admin/assistant/decisions', { method: 'POST', body }), onSuccess: again, onError: failed });
  const undo = useMutation({ mutationKey: ['assistant'], mutationFn: (batch: string) => api<{ count: number }>('/admin/assistant/undo', { method: 'POST', body: { batch } }), onSuccess: again, onError: failed });
  return { decide, undo };
}

const TALK = ['assistant-talk'];
/** Lo que se está esperando del bot se pregunta también cada tanto, por si el aviso en vivo se pierde. */
export const useTalk = (on: boolean) => useQuery({ queryKey: TALK, queryFn: () => api<ChatMessage[]>('/admin/assistant/talk'), enabled: on, refetchInterval: (q) => (q.state.data?.at(-1)?.working ? 5_000 : false) });

/** Lo que se hace en la conversación. Cada cosa vuelve a traerla, y los errores siempre se muestran. */
export function useTalking() {
  const client = useQueryClient(), again = () => client.invalidateQueries({ queryKey: TALK }), failed = (error: Error) => { toast.error(error.message); void again(); };
  const say = useMutation({ mutationFn: (body: z.input<typeof ChatInput>) => api('/admin/assistant/talk', { method: 'POST', body }), onSuccess: again, onError: failed });
  const compare = useMutation({ mutationKey: ['assistant'], mutationFn: (id: string) => api(`/admin/assistant/talk/${id}/compare`, { method: 'POST' }), onSuccess: () => Promise.all([again(), client.invalidateQueries({ queryKey: ['assistant'] })]), onError: failed });
  const toImport = useMutation({ mutationKey: ['assistant'], mutationFn: (id: string) => api<{ id: string }>(`/admin/assistant/talk/${id}/import`, { method: 'POST' }), onSuccess: () => client.invalidateQueries({ queryKey: ['imports'] }), onError: failed });
  const restart = useMutation({ mutationFn: () => api('/admin/assistant/talk/restart', { method: 'POST' }), onSuccess: () => { client.setQueryData(TALK, []); }, onError: failed });
  return { say, compare, toImport, restart, again };
}

/** Le pregunta a la inteligencia artificial y va entregando la respuesta a medida que llega, un renglón por pedazo. */
export async function ask(text: string, onPiece: (piece: ChatPiece) => void, signal: AbortSignal) {
  const res = await fetch('/api/admin/assistant/talk/ask', { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }), signal });
  if (!res.ok || !res.body) throw new ApiError(res.status, ((await res.json().catch(() => null)) as { message?: string } | null)?.message ?? 'No pude responder. Intenta otra vez en un momento.');
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  for (let rest = '', over = false; !over;) {
    const { done, value } = await reader.read(); over = done; rest += value ?? '';
    const lines = rest.split('\n'); rest = lines.pop()!;
    for (const line of lines) if (line) onPiece(JSON.parse(line) as ChatPiece);
  }
}
