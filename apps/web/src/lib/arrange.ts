import { useQueryClient } from '@tanstack/react-query';
import { useState, type DragEvent } from 'react';
import { toast } from 'sonner';
import { api } from './api';

/** La lista con `id` justo antes de `before`; null es al final. */
export function place(ids: string[], id: string, before: string | null): string[] {
  const rest = ids.filter((x) => x !== id), at = before === null ? -1 : rest.indexOf(before);
  return at < 0 ? [...rest, id] : [...rest.slice(0, at), id, ...rest.slice(at)];
}
export const inOrder = <T extends { id: string }>(items: T[], ids: string[]): T[] => ids.flatMap((id) => items.find((i) => i.id === id) ?? []);

/** Ordena al instante, lo guarda y ofrece devolverlo. */
export function useReorder<T>(key: string, path: string, ids: string[], apply: (data: T, ids: string[]) => T) {
  const client = useQueryClient();
  const send = async (next: string[]) => {
    await client.cancelQueries({ queryKey: [key] });
    client.setQueryData<T>([key], (data) => data && apply(data, next));
    try { await api(path, { method: 'PUT', body: { ids: next } }); return true; }
    catch (error) { toast.error((error as Error).message); return false; }
    finally { void client.invalidateQueries({ queryKey: [key] }); }
  };
  return async (id: string, before: string | null) => {
    const next = place(ids, id, before);
    if (id !== before && next.join() !== ids.join() && await send(next)) toast.success('Orden guardado', { action: { label: 'Deshacer', onClick: () => void send(ids) } });
  };
}

/** Arrastrar y soltar dentro de una misma lista. `row`: van de lado a lado; si no, una debajo de otra. */
export function useDrag(list: string, ids: string[], move: (id: string, before: string | null) => void, row = false) {
  const [before, setBefore] = useState<string | null>();
  const kind = `application/x-athenea-${list}`.toLowerCase(), on = (e: DragEvent) => e.dataTransfer.types.includes(kind);
  return {
    /** Antes de cuál caería: null es al final, undefined es que no se arrastra nada. */
    before,
    item: (id: string) => ({ draggable: true, onDragStart: (e: DragEvent) => { e.stopPropagation(); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData(kind, id); } }),
    zone: {
      onDragOver: (e: DragEvent) => {
        if (!on(e)) return;
        e.preventDefault(); e.stopPropagation();
        const at = (e.target as Element).closest<HTMLElement>('[data-drag]');
        if (!at || !ids.includes(at.dataset.drag!)) return;
        const box = at.getBoundingClientRect(), i = ids.indexOf(at.dataset.drag!);
        setBefore((row ? e.clientX < box.left + box.width / 2 : e.clientY < box.top + box.height / 2) ? ids[i]! : ids[i + 1] ?? null);
      },
      onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setBefore(undefined); },
      onDrop: (e: DragEvent) => { if (on(e)) { e.preventDefault(); e.stopPropagation(); const id = e.dataTransfer.getData(kind); if (id && before !== undefined) move(id, before); } setBefore(undefined); },
    },
  };
}
