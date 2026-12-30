'use client';
import { IconPlus } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { byTime, noon } from '@/lib/agenda';
import { longDate, monthName, monthOf } from '@/lib/live';
import { cx } from '../ui';
import { under, usePointerDrag } from './drag';
import { Chip, canMove, fits, stateOf, type Shown, type ViewProps } from './parts';

const WEEK = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'], LINE = 25, HEAD = 36, ROOMY = 50;

export function MonthView({ days, month, today, now, shown, loading, narrow, onOpen, onToggle, onDay, onSlot, onReslot }: ViewProps & { month: string }) {
  const grid = useRef<HTMLOListElement>(null), held = useRef<string>(undefined);
  const [drag, setDrag] = useState<{ key: string; day: string }>();
  const [height, setHeight] = useState(110);
  // Medida como si la letra fuera de 16 px: el tamaño se elige en Personalización
  useEffect(() => { const watch = new ResizeObserver(([entry]) => setHeight(entry!.contentRect.height / (days.length / 7) / (parseFloat(getComputedStyle(document.documentElement).fontSize) / 16))); watch.observe(grid.current!); return () => watch.disconnect(); }, [days.length]);
  const drop = () => { held.current = undefined; setDrag(undefined); };
  const grab = usePointerDrag<Shown>({
    onMove: (s, at) => {
      const day = under(grid.current?.children, at)?.dataset.day;
      if (day && day !== held.current && (day === s.day || fits(s.kind, { ...s, day }, now))) { held.current = day; setDrag({ key: s.key, day }); }
    },
    onDrop: (s) => { const day = held.current; drop(); if (day && day !== s.day) onReslot(s.key, { day, time: s.time, minutes: s.minutes }); },
    onCancel: drop,
  });
  const byDay = Map.groupBy(shown, (s) => (drag?.key === s.key ? drag.day : s.day)), first = (s: Shown) => Number(drag?.key === s.key || !s.item);
  const room = Math.max(1, Math.floor((height - HEAD) / LINE));
  return (
    <section aria-label="Calendario" className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div aria-hidden className="grid grid-cols-7 pb-1.5 text-xs text-muted">{WEEK.map((d) => <span key={d} className="px-2 max-md:text-center">{d}</span>)}</div>
      <ol ref={grid} aria-busy={loading} style={{ gridTemplateRows: `repeat(${days.length / 7}, ${narrow ? '3.5rem' : 'minmax(0, 1fr)'})` }} className="grid flex-1 grid-cols-7 gap-px overflow-hidden rounded-xl border border-line bg-line">
        {days.map((day) => {
          const past = day < today, on = [...(byDay.get(day) ?? [])].sort((a, b) => first(b) - first(a) || byTime(a, b)), date = longDate(noon(day)), number = Number(day.slice(8)), other = monthOf(day) !== month;
          const roomy = on.length === 1 && height - HEAD >= ROOMY, visible = on.length > room ? on.slice(0, room - 1) : on, more = on.length - visible.length;
          return (
            <li key={day} data-day={day} className={cx('group/day relative min-h-0 min-w-0', other ? 'bg-wash' : 'bg-sheet', drag?.day === day && 'z-1 shadow-[inset_0_0_0_2px_var(--color-brand)]')}>
              {narrow ? <button type="button" aria-label={`Ver el ${date.toLowerCase()}${on.length ? `, ${on.length} ${on.length === 1 ? 'cosa' : 'cosas'}` : ''}`} onClick={() => onDay(day)} className="absolute inset-0 -outline-offset-2" />
                : past ? null : <button type="button" aria-label={`Crear el ${date.toLowerCase()}`} onClick={() => onSlot({ day, time: null, minutes: 0 })} className="absolute inset-0 -outline-offset-2 transition-colors duration-150 hover:bg-brand-wash/50"><IconPlus size={16} aria-hidden className="absolute top-2 right-2 text-brand opacity-0 transition-opacity duration-150 group-hover/day:opacity-100 in-data-dragging:hidden" /></button>}
              <button type="button" {...(past && !narrow ? { 'aria-label': `Ver el ${date.toLowerCase()}` } : { tabIndex: -1, 'aria-hidden': true })} title="Ver el día" onClick={() => onDay(day)} className={cx('tnum relative m-1 grid size-7 place-items-center rounded-full max-md:pointer-events-none max-md:mx-auto', day === today ? 'bg-ink font-semibold text-sheet' : cx('hover:bg-ink/8', past || other ? 'text-muted' : 'text-ink'))}>{number}{number === 1 ? <span className="absolute left-full max-md:hidden">{monthName(day).slice(0, 3).toLowerCase()}</span> : null}</button>
              {narrow ? <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center gap-0.5">{on.slice(0, 4).map((s) => { const { over, urgent, done } = stateOf(s, now); return <span key={s.key} className={cx('size-1.5 rounded-full', s.kind === 'task' ? done ? 'bg-line-strong' : 'shadow-[inset_0_0_0_1.5px_var(--color-ink)]' : over ? 'bg-line-strong' : urgent ? 'bg-warn' : 'bg-brand')} />; })}</span> : (
                <div className="pointer-events-none relative space-y-[3px] px-1">
                  {visible.map((s) => <Chip key={s.key} shown={s} now={now} roomy={roomy} lifted={drag?.key === s.key} onOpen={() => onOpen(s.key)} onToggle={() => s.item && onToggle(s.item)} onGrab={(e) => { if (canMove(s, now)) grab(e, s); }} />)}
                  {more ? <button type="button" onClick={() => onDay(day)} aria-label={`Ver las ${on.length} del ${date.toLowerCase()}`} className="pointer-events-auto block h-5 rounded-md px-1.5 text-xs font-medium text-muted hover:bg-ink/6 hover:text-ink">{more} más</button> : null}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
