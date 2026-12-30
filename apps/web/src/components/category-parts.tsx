'use client';
import { useQueryClient } from '@tanstack/react-query';
import { IconEyeOff, IconPlus } from '@tabler/icons-react';
import Link from 'next/link';
import { useState, type DragEvent } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { sentenceCase } from '@/lib/copy';
import { plural } from '@/lib/format';
import { saveShown } from '@/lib/shown';
import { applyOrder, placeAt, type OnPage } from '@/lib/tree';
import type { Category } from '@/lib/types';
import { Thumb, cx } from './ui';

export const WHY: Record<OnPage, string | null> = { shown: null, hidden: 'Oculta', above: 'Oculta con su línea', empty: 'Vacía, no sale', opening: 'Sin productos aún' };

/** Ordena o muda al instante y ofrece devolverlo: soltar algo donde no era es fácil. */
export function useCategoryOrder(categories: Category[]) {
  const client = useQueryClient();
  const send = async (parentId: string | null, ids: string[]) => {
    const ok = await saveShown<Category[]>(client, 'categories', (all) => applyOrder(all, parentId, ids), () => api('/admin/catalog/categories/order', { method: 'PUT', body: { parentId, ids } }));
    void client.invalidateQueries({ queryKey: ['products'] });
    return ok;
  };
  return async (id: string, parentId: string | null, before: string | null) => {
    const moved = categories.find((c) => c.id === id);
    if (!moved || id === before) return;
    const was = categories.filter((c) => c.parentId === moved.parentId).map((c) => c.id), ids = placeAt(categories, parentId, id, before);
    if (moved.parentId === parentId && ids.join() === was.join()) return;
    if (!(await send(parentId, ids))) return;
    const to = categories.find((c) => c.id === parentId);
    toast.success(moved.parentId === parentId ? 'Orden guardado' : `${sentenceCase(moved.name)} ahora está en ${to ? sentenceCase(to.name) : 'la primera fila'}`, { action: { label: 'Deshacer', onClick: () => {
      // Lo que se haya mudado después se queda donde quedó
      const now = new Map((client.getQueryData<Category[]>(['categories']) ?? categories).map((c) => [c.id, c.parentId]));
      void send(moved.parentId, was.filter((x) => x === id || now.get(x) === moved.parentId));
    } } });
  };
}
export type Move = ReturnType<typeof useCategoryOrder>;

const KIND = 'application/x-athenea-category';
export const drags = (kind: 'line' | 'inside', id: string) => ({
  draggable: true,
  onDragStart: (e: DragEvent) => { e.stopPropagation(); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData(`${KIND}-${kind}`, id); },
});
export const carries = (e: DragEvent, kind: 'line' | 'inside') => e.dataTransfer.types.includes(`${KIND}-${kind}`);
export const dropped = (e: DragEvent, kind: 'line' | 'inside') => e.dataTransfer.getData(`${KIND}-${kind}`);

/** Las categorías de adentro, como portadas. Se arrastran para ordenarlas, también hacia otra línea. */
export function Covers({ parent, inside, states, all, move }: { parent: Category; inside: Category[]; states: Map<string, { state: OnPage; published: number }>; all: Category[]; move: Move }) {
  // Antes de cuál caería lo que se arrastra: null es al final
  const [before, setBefore] = useState<string | null>();
  const over = (e: DragEvent) => {
    if (!carries(e, 'inside')) return;
    e.preventDefault(); e.stopPropagation();
    const at = (e.target as Element).closest<HTMLElement>('[data-id]');
    if (!at) return setBefore(null);
    const box = at.getBoundingClientRect(), i = inside.findIndex((c) => c.id === at.dataset.id);
    setBefore(e.clientX < box.left + box.width / 2 ? inside[i]!.id : inside[i + 1]?.id ?? null);
  };
  return (
    <ul className="grid min-h-full content-start grid-cols-[repeat(auto-fill,minmax(6.25rem,1fr))] gap-x-3 gap-y-4" onDragOver={over} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setBefore(undefined); }}
      onDrop={(e) => { const id = dropped(e, 'inside'); if (id) { e.preventDefault(); e.stopPropagation(); if (id !== before) void move(id, parent.id, before ?? null); } setBefore(undefined); }}>
      {inside.map((c) => {
        const { state, published } = states.get(c.id)!, why = WHY[state], within = all.filter((x) => x.parentId === c.id).length;
        return (
          <li key={c.id} data-id={c.id} className={cx('relative min-w-0', before === c.id && MARK)}>
            <Link href={`/panel/categorias/${c.id}`} {...drags('inside', c.id)} className="group block cursor-grab rounded-xl active:cursor-grabbing">
              <span className="relative block">
                <Thumb src={c.imageUrl} className={cx('aspect-square w-full rounded-xl border-0! bg-canvas transition-shadow duration-150 group-hover:shadow-[0_0_0_2px_var(--color-ink)]', Boolean(why) && '[&>img]:opacity-40 [&>img]:grayscale')} />
                {state === 'hidden' ? <span className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-sheet text-muted"><IconEyeOff size={15} aria-hidden /></span> : null}
              </span>
              <span className={cx('mt-1.5 line-clamp-2 leading-tight font-medium [overflow-wrap:anywhere]', why ? 'text-muted' : 'text-ink')}>{sentenceCase(c.name)}</span>
              <span className="tnum mt-0.5 block text-xs text-muted">{why ?? plural(published, 'producto', 'productos')}{within ? <span className="block">{plural(within, 'categoría', 'categorías')} dentro</span> : null}</span>
            </Link>
          </li>
        );
      })}
      <li className={cx('relative min-w-0', inside.length ? before === null && MARK : 'col-span-full')}>
        <Link href={`/panel/categorias/nueva?dentro=${parent.id}`} aria-label={`Agregar categoría en ${sentenceCase(parent.name)}`} className={cx('flex items-center justify-center gap-1 rounded-xl border border-dashed text-muted transition-colors duration-150 hover:border-brand hover:text-brand', inside.length ? 'aspect-square flex-col' : 'h-10 w-fit px-3.5', before === null && !inside.length ? 'border-brand bg-brand-wash' : 'border-ink/20')}><IconPlus size={inside.length ? 20 : 16} aria-hidden />{inside.length ? 'Agregar' : 'Agregar categoría'}</Link>
      </li>
    </ul>
  );
}
const MARK = 'before:absolute before:top-0 before:-left-[0.4375rem] before:h-24 before:w-[3px] before:rounded-full before:bg-brand';
