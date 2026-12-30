'use client';
import { IconPlus } from '@tabler/icons-react';
import { useState } from 'react';
import type { Item } from '@/lib/agenda';
import { addDays, dateParts } from '@/lib/live';
import { noon } from '@/lib/agenda';
import { Button, cx } from '../ui';
import { Check, dayName, slotName, stateOf } from './parts';

const FEW = 6;
/** Lo que falta por hacer y lo que viene, sin tener que buscarlo en el calendario. */
export function Side({ tasks, next, now, today, onOpen, onToggle, onNote }: { tasks: Item[]; next: Item[]; now: number; today: string; onOpen: (key: string) => void; onToggle: (item: Item) => void; onNote: (title: string) => Promise<boolean> }) {
  const [text, setText] = useState(''), [all, setAll] = useState<Record<string, boolean>>({}), [busy, setBusy] = useState(false);
  const cut = (id: string, items: Item[]) => (all[id] ? items : items.slice(0, FEW)), more = (id: string, items: Item[], name: string) => (items.length > FEW ? <Button size="sm" variant="ghost" className="mt-1 -ml-3" onClick={() => setAll({ ...all, [id]: !all[id] })}>{all[id] ? 'Ver menos' : `Ver ${name} ${items.length}`}</Button> : null);
  const note = async () => { const title = text.trim(); if (!title || busy) return; setBusy(true); if (await onNote(title)) setText((now) => (now.trim() === title ? '' : now)); setBusy(false); };
  return (
    <>
      <section aria-label="Pendientes">
        <h2 className="text-base">Pendientes</h2>
        <form className="mt-2 flex items-center gap-2.5 border-b border-line-strong pb-1 focus-within:border-brand" onSubmit={(e) => { e.preventDefault(); void note(); }}>
          <IconPlus size={16} aria-hidden className="shrink-0 text-muted" /><input aria-label="Anotar un pendiente para hoy" placeholder="Anotar para hoy" maxLength={200} autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} className="h-8 min-w-0 flex-1 bg-transparent text-ink outline-none pointer-coarse:h-10 pointer-coarse:text-[1rem]" />
          {text.trim() ? <Button type="submit" size="sm" variant="ghost" loading={busy}>Anotar</Button> : null}
        </form>
        {tasks.length ? <ul className="mt-1.5">{cut('tasks', tasks).map((item) => { const { late } = stateOf({ ...item, item }, now); return (
          <li key={item.key} data-row={item.key} className="group flex items-start gap-2.5 py-1.5">
            <Check done={false} title={item.title} onToggle={() => onToggle(item)} className="mt-0.5" />
            <button type="button" onClick={() => onOpen(item.key)} aria-label={`Abrir ${item.title}`} className="min-w-0 flex-1 text-left"><span className="line-clamp-2 leading-snug font-medium text-ink [overflow-wrap:anywhere] group-hover:text-brand">{item.title}</span><span className={cx('tnum block text-xs', late ? 'font-medium text-warn' : 'text-muted')}>{late ? 'Atrasado, del ' : ''}{late ? `${dateParts(noon(item.day)).day} de ${dateParts(noon(item.day)).month}` : dayName(item.day, today)}{item.time ? `, ${slotName(item, 'task')}` : ''}</span></button>
          </li>); })}</ul> : <p className="mt-3 text-muted">Nada pendiente.</p>}
        {more('tasks', tasks, 'los')}
      </section>
      <section aria-label="Las que vienen">
        <h2 className="text-base">Las que vienen</h2>
        {next.length ? <ol className="mt-2">{cut('next', next).map((item) => { const { day, month } = dateParts(noon(item.day)), { urgent, live } = stateOf({ ...item, item }, now); return (
          <li key={item.key} data-row={item.key}><button type="button" onClick={() => onOpen(item.key)} aria-label={`Abrir ${item.title}, ${day} de ${month}`} className="group grid w-full grid-cols-[2.25rem_minmax(0,1fr)] gap-x-2.5 py-2 text-left -outline-offset-2">
            <span className="tnum text-center"><span className="block text-lg leading-5 font-semibold text-ink">{day}</span><span className="block text-xs text-muted">{month.slice(0, 3)}</span></span>
            <span className="min-w-0"><span className="line-clamp-2 leading-snug font-medium text-ink [overflow-wrap:anywhere] group-hover:text-brand">{item.title}</span><span className={cx('tnum block text-xs', live ? 'font-medium text-brand' : urgent ? 'font-medium text-warn' : 'text-muted')}>{live ? 'En vivo ahora' : urgent ? `${item.day === today ? 'Hoy' : item.day === addDays(today, 1) ? 'Mañana' : slotName(item)}, falta el enlace` : slotName(item)}</span></span>
          </button></li>); })}</ol> : <p className="mt-2 text-muted">Ninguna programada. Toca un día del calendario para crear la primera.</p>}
        {more('next', next, 'las')}
      </section>
    </>
  );
}
