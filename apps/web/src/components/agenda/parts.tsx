'use client';
import { IconCalendar, IconCheck, IconChevronDown, IconChevronLeft, IconChevronRight, IconLinkOff } from '@tabler/icons-react';
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { daysOf, noon, startOf, type Item, type Slot } from '@/lib/agenda';
import { addDays, countdown, dayKey, isLive, longDate, monthName, monthOf, shiftMonth, timeName, timeRange, upcoming } from '@/lib/live';
import { Button, cx } from '../ui';

/** Lo que se dibuja en el calendario: algo guardado o, sin `item`, lo que se está escribiendo. */
export type Shown = Slot & { key: string; title: string; kind: Item['kind']; item?: Item };
export interface ViewProps {
  days: string[]; today: string; now: number; shown: Shown[]; loading: boolean; narrow: boolean;
  onOpen: (key: string) => void; onToggle: (item: Item) => void; onDay: (day: string) => void;
  /** Tocar o trazar un espacio vacío. */
  onSlot: (slot: Slot, drawn?: boolean) => void;
  /** Mover o estirar algo. */
  onReslot: (key: string, slot: Slot) => void;
}

export const lengthName = (m: number) => (m < 60 ? `${m} minutos` : m % 30 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${String(m / 60).replace('.', ',')} ${m === 60 ? 'hora' : 'horas'}`);
export const slotName = (slot: Slot, kind: Item['kind'] = 'session') => (!slot.time ? 'Todo el día' : kind === 'task' ? timeName(slot.time) : timeRange({ startsAt: startOf(slot), minutes: slot.minutes }));
/** "Hoy", "Mañana", "Martes 5 de enero". */
export const dayName = (day: string, today: string) => (day === today ? 'Hoy' : day === addDays(today, 1) ? 'Mañana' : day === addDays(today, -1) ? 'Ayer' : `${longDate(noon(day))}${day.slice(0, 4) === today.slice(0, 4) || Math.abs(Date.parse(day) - Date.parse(today)) < 120 * 86_400_000 ? '' : ` de ${day.slice(0, 4)}`}`);

const timed = (s: Slot) => ({ startsAt: startOf(s), minutes: s.minutes });
export function stateOf(s: Shown, now: number) {
  const session = s.item?.kind === 'session' ? s.item.session : undefined, over = s.kind === 'session' ? !upcoming([timed(s)], now).length : false, left = new Date(startOf(s)).getTime() - now;
  return {
    draft: !s.item, over, live: s.kind === 'session' && Boolean(s.item) && isLive(timed(s), now), done: s.item?.kind === 'task' && s.item.task.done,
    late: s.item?.kind === 'task' && !s.item.task.done && s.day < dayKey(now), nolink: Boolean(session) && !over && !session!.joinUrl,
    /** Falta poco y no hay por dónde entrar. */
    urgent: Boolean(session) && !over && !session!.joinUrl && left < 7 * 86_400_000,
  };
}
/** Una sesión que ya empezó no se mueve; un pendiente, sí, aunque se haya atrasado. */
export const canMove = (s: Shown, now: number) => (s.kind === 'task' ? !stateOf(s, now).done : new Date(startOf(s)).getTime() > now);
/** Nada cae en el pasado. */
export const fits = (kind: Item['kind'], slot: Slot, now: number) => (kind === 'task' ? slot.day >= dayKey(now) : new Date(startOf(slot)).getTime() >= now);

export function lookOf(s: Shown, now: number): string {
  const { draft, over, live, done, late, urgent } = stateOf(s, now);
  if (draft) return 'bg-ink text-sheet';
  if (s.kind === 'task') return done ? 'text-muted' : cx('bg-sheet text-ink shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:shadow-[inset_0_0_0_1px_var(--color-ink)]', late && 'bg-warn-wash');
  return live ? 'bg-brand text-sheet' : over ? 'bg-ink/6 text-muted hover:bg-ink/10' : urgent ? 'bg-warn-wash text-ink hover:shadow-[0_0_0_1.5px_var(--color-warn)]' : 'bg-brand-wash text-ink hover:shadow-[0_0_0_1.5px_var(--color-brand)]';
}
export const spoken = (s: Shown, now: number) => { const { nolink, done } = stateOf(s, now); return `Abrir ${s.title}, ${longDate(noon(s.day)).toLowerCase()}, ${slotName(s, s.kind).toLowerCase()}${nolink ? ', falta el enlace' : ''}${done ? ', hecho' : ''}`; };

/** La casilla de un pendiente. */
export function Check({ done, title, onToggle, className }: { done: boolean; title: string; onToggle: () => void; className?: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={done} aria-label={`Hecho: ${title}`} title={done ? 'Volver a dejarlo pendiente' : 'Marcar como hecho'} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onToggle(); }}
      className={cx('group/check relative grid size-4 shrink-0 place-items-center rounded-full border-[1.5px] transition-colors duration-150 after:absolute after:-inset-2', done ? 'border-ok bg-ok text-sheet' : 'border-ink/45 bg-sheet hover:border-ok', className)}>
      <IconCheck size={11} stroke={3} aria-hidden className={cx('transition-opacity duration-150', done ? '' : 'text-ok opacity-0 group-hover/check:opacity-100')} />
    </button>
  );
}

/** Algo en una casilla del mes. Si está solo en su día, el título tiene dos renglones más. */
export function Chip({ shown: s, now, roomy, lifted, onOpen, onToggle, onGrab }: { shown: Shown; now: number; roomy: boolean; lifted?: boolean; onOpen: () => void; onToggle: () => void; onGrab: (e: PointerEvent) => void }) {
  const { draft, live, nolink, urgent, done } = stateOf(s, now), hour = s.time ? timeName(s.time) : '';
  return (
    <div data-item={s.key} onPointerDown={onGrab} className={cx('pointer-events-auto relative flex min-w-0 touch-manipulation rounded-md text-xs leading-tight transition-[box-shadow,background-color] duration-150 select-none [-webkit-touch-callout:none]', lookOf(s, now), canMove(s, now) && 'cursor-grab', lifted && 'z-10 shadow-float!')}>
      {s.kind === 'task' && s.item ? <span className="grid shrink-0 place-items-center pl-1.5"><Check done={Boolean(done)} title={s.title} onToggle={onToggle} className="size-3.5!" /></span> : null}
      <button type="button" disabled={draft} onClick={(e) => { e.stopPropagation(); onOpen(); }} aria-label={draft ? undefined : spoken(s, now)} title={urgent ? 'Falta el enlace' : undefined} className={cx('min-w-0 flex-1 cursor-[inherit] px-1.5 py-1 text-left', !roomy && 'flex h-5.5 items-center gap-1')}>
        {roomy ? <><span className={cx('tnum flex items-center justify-between', urgent && 'text-warn')}>{live ? 'En vivo' : hour || (draft ? 'Todo el día' : '')}{nolink ? <IconLinkOff size={13} aria-hidden className={urgent ? '' : 'text-muted'} /> : null}</span><span className={cx('line-clamp-2 font-medium [overflow-wrap:anywhere]', done && 'line-through')}>{s.title}</span></>
          : <>{urgent ? <IconLinkOff size={12} aria-hidden className="shrink-0 text-warn" /> : null}{hour ? <span className="tnum shrink-0 opacity-75">{live ? 'En vivo' : hour.replace(/ ([ap])\. m\.$/, '$1')}</span> : null}<span className={cx('truncate font-medium', done && 'line-through')}>{s.title}</span></>}
      </button>
    </div>
  );
}

const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
/** Un mes pequeño para saltar a un día. `min`: los de antes no se pueden elegir. */
export function MiniMonth({ value, today, range, busy, min, onPick }: { value: string; today: string; range?: string[]; busy?: Set<string>; min?: string; onPick: (day: string) => void }) {
  const [at, setAt] = useState({ month: monthOf(value), of: value });
  const month = at.of === value ? at.month : monthOf(value), show = (by: number) => setAt({ month: shiftMonth(month, by), of: value });
  return (
    <div>
      <div className="mb-1 flex h-8 items-center"><p aria-live="polite" className="mr-auto pl-2 font-semibold text-ink">{monthName(month)}</p><Button variant="ghost" size="icon" aria-label="Mostrar el mes anterior" onClick={() => show(-1)}><IconChevronLeft size={16} /></Button><Button variant="ghost" size="icon" aria-label="Mostrar el mes siguiente" onClick={() => show(1)}><IconChevronRight size={16} /></Button></div>
      <div aria-hidden className="grid grid-cols-7 text-center text-xs text-muted">{LETTERS.map((d, i) => <span key={i} className="py-1">{d}</span>)}</div>
      <div className="grid grid-cols-7">
        {daysOf('mes', `${month}-01`).map((day) => {
          const on = day === value, inside = range?.includes(day), other = monthOf(day) !== month;
          return (
            <button key={day} type="button" disabled={Boolean(min) && day < min!} aria-label={longDate(noon(day))} aria-current={day === today ? 'date' : undefined} aria-pressed={on} onClick={() => onPick(day)}
              className={cx('tnum relative grid h-8 place-items-center text-xs disabled:opacity-35 pointer-coarse:h-10', inside && 'bg-ink/5 first:rounded-l-full last:rounded-r-full [&:nth-child(7n)]:rounded-r-full [&:nth-child(7n+1)]:rounded-l-full')}>
              <span className={cx('grid size-7 place-items-center rounded-full transition-colors duration-150', on ? 'bg-ink font-semibold text-sheet' : day === today ? 'font-semibold text-brand hover:bg-ink/6' : other ? 'text-muted hover:bg-ink/6' : 'text-ink hover:bg-ink/6')}>{Number(day.slice(8))}</span>
              {busy?.has(day) && !on ? <span aria-hidden className="absolute bottom-0.5 size-1 rounded-full bg-brand" /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** El día de algo: se ve escrito completo y al tocarlo abre el mes. */
export function DayField({ value, today, onChange }: { value: string; today: string; onChange: (day: string) => void }) {
  const [open, setOpen] = useState(false), root = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    // Al final de una lista con desplazamiento, el mes quedaría cortado
    root.current?.querySelector('[role=dialog]')?.scrollIntoView({ block: 'nearest' });
    const outside = (e: globalThis.PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  return (
    <div ref={root} className="relative" onKeyDown={(e) => { if (open && e.key === 'Escape') { e.stopPropagation(); setOpen(false); button.current?.focus(); } }}>
      <button ref={button} type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={`Día: ${longDate(noon(value))}`} onClick={() => setOpen(!open)} className="group flex h-9 w-full items-center gap-2 rounded-lg border border-line-strong bg-sheet pr-2.5 pl-3 font-medium text-ink transition-colors duration-150 hover:border-ink/35 aria-expanded:border-ink/50 pointer-coarse:h-11">
        <IconCalendar size={16} aria-hidden className="shrink-0 text-muted" /><span className="tnum min-w-0 flex-1 truncate text-left">{dayName(value, today)}</span><IconChevronDown size={15} aria-hidden className="shrink-0 text-muted transition-transform duration-200 ease-out group-aria-expanded:rotate-180" />
      </button>
      {open ? <div role="dialog" aria-label="Elegir el día" className="menu absolute top-full left-0 z-30 mt-1.5 w-64 scroll-mb-3 rounded-xl border border-line bg-sheet p-2 shadow-float"><MiniMonth value={value} today={today} min={value < today ? value : today} onPick={(day) => { onChange(day); setOpen(false); button.current?.focus(); }} /></div> : null}
    </div>
  );
}

/** Dos o tres opciones a la vista. */
export function Segments<T extends string>({ label, value, options, onChange, className }: { label: string; value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (value: T) => void; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cx('flex rounded-lg bg-ink/6 p-0.5', className)}>
      {options.map((o) => <button key={o.value} type="button" aria-pressed={o.value === value} title={o.title} onClick={() => onChange(o.value)} className={cx('h-8 flex-1 rounded-md px-3 font-medium transition-colors duration-150 pointer-coarse:h-10', o.value === value ? 'bg-lift text-ink shadow-button' : 'text-muted hover:text-ink')}>{o.label}</button>)}
    </div>
  );
}
export const when = (slot: Slot, now: number) => countdown(timed(slot), now);
