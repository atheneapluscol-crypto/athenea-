'use client';
import { IconLinkOff } from '@tabler/icons-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SNAP, byTime, drawn, lanes, movedTo, noon, stretched, tapped, toMinutes, toTime, type Slot } from '@/lib/agenda';
import { dateParts, longDate, timeName, toField } from '@/lib/live';
import { cx } from '../ui';
import { under, usePointerDrag, type Point } from './drag';
import { Check, Chip, canMove, fits, lookOf, slotName, spoken, stateOf, type Shown, type ViewProps } from './parts';

/** Alto de una hora, y lo mínimo que mide algo para que se lea. */
const HOUR = 48, SMALL = 23, px = (minutes: number) => (minutes * HOUR) / 60, HOURS = Array.from({ length: 24 }, (_, h) => h);
type Grip = { mode: 'move' | 'stretch'; shown: Shown; grab: number } | { mode: 'draw'; day: string; from: number };

/** La semana o el día por horas: se toca o se traza un rato para crear, se arrastra para mover y se estira de abajo para alargar. */
export function HoursView({ days, today, now, shown, loading, narrow, onOpen, onToggle, onDay, onSlot, onReslot }: ViewProps) {
  const box = useRef<HTMLDivElement>(null), head = useRef<HTMLDivElement>(null), columns = useRef<HTMLDivElement>(null), strip = useRef<HTMLDivElement>(null), held = useRef<Slot>(undefined);
  const [drag, setDrag] = useState<{ key: string; slot: Slot }>();
  const clock = toMinutes(toField(new Date(now).toISOString()).slice(11));

  // Abre donde hay algo; al pasar de semana solo se corre si lo de esa semana quedó por fuera
  const span = [...shown.filter((s) => s.time && days.includes(s.day)).flatMap((s) => [toMinutes(s.time!), toMinutes(s.time!) + s.minutes]), ...(days.includes(today) ? [clock] : [])], first = useRef(true), key = `${days[0]}|${loading}`;
  useLayoutEffect(() => {
    const el = box.current!, room = el.clientHeight - head.current!.offsetHeight, [lo, hi] = [Math.min(...span, ...(span.length ? [] : [480])), Math.max(...span, ...(span.length ? [] : [1080]))];
    const seen = px(lo) >= el.scrollTop && px(hi) <= el.scrollTop + room, to = Math.round((px(hi - lo) > room - 60 ? px(lo) - 40 : px((lo + hi) / 2) - room / 2) / HOUR) * HOUR - 12;
    if (first.current) el.scrollTop = to; else if (!seen && span.length) el.scrollTo({ top: to, behavior: 'smooth' });
    if (!loading) first.current = false;
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `key` ya dice cuándo: al pasar de semana y al terminar de cargar
  }, [key]);

  // Lo que se está escribiendo siempre queda a la vista, aunque se le cambie la hora desde la ficha
  const written = shown.find((s) => s.key === 'draft'), at = written?.time ? toMinutes(written.time) : undefined;
  useEffect(() => {
    if (at === undefined) return;
    const el = box.current!, room = (el.clientHeight - head.current!.offsetHeight) * (narrow ? 0.45 : 1);
    if (px(at) < el.scrollTop || px(at) + HOUR > el.scrollTop + room) el.scrollTo({ top: px(at) - room / 3, behavior: 'smooth' });
  }, [at, narrow]);

  const spot = (at: Point) => { const column = under(columns.current?.querySelectorAll('[data-day]'), at, true); return column ? { day: column.dataset.day!, at: ((at.y - column.getBoundingClientRect().top) / HOUR) * 60 } : undefined; };
  const show = (key: string, slot: Slot) => { const was = held.current; if (was && was.day === slot.day && was.time === slot.time && was.minutes === slot.minutes) return; held.current = slot; setDrag({ key, slot }); };
  const drop = () => { held.current = undefined; setDrag(undefined); };
  const grab = usePointerDrag<Grip>({
    edges: () => { const r = box.current?.getBoundingClientRect(); return r ? { box: box.current!, top: r.top + head.current!.offsetHeight, bottom: r.bottom } : null; },
    onMove: (grip, at) => {
      const on = spot(at);
      if (!on) return;
      if (grip.mode === 'draw') { const least = grip.day === today ? Math.ceil(clock / SNAP) * SNAP : 0; return show('trazo', drawn(grip.day, Math.max(least, grip.from), Math.max(least, on.at))); }
      const { shown: s } = grip;
      if (grip.mode === 'stretch') return show(s.key, stretched(s, on.at));
      const above = at.y < head.current!.getBoundingClientRect().bottom, slot = above ? { ...pick(s), day: on.day, time: null } : movedTo(pick(s), on.day, on.at, s.time ? grip.grab : 10);
      if (above && s.kind === 'session') return;
      if (fits(s.kind, slot, now)) show(s.key, slot);
    },
    onDrop: (grip) => {
      const slot = held.current; drop();
      if (!slot) return;
      if (grip.mode === 'draw') onSlot(slot, true);
      else if (slot.day !== grip.shown.day || slot.time !== grip.shown.time || slot.minutes !== grip.shown.minutes) onReslot(grip.shown.key, slot);
    },
    onCancel: drop,
  });

  const placed: Shown[] = [...shown.map((s) => (drag?.key === s.key ? { ...s, ...drag.slot } : s)), ...(drag?.key === 'trazo' ? [{ ...drag.slot, key: 'trazo', title: '', kind: 'session' as const }] : [])];
  const cols = { gridTemplateColumns: `3.25rem repeat(${days.length}, minmax(0, 1fr))` }, one = days.length === 1;
  return (
    <section aria-label="Calendario" className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div ref={box} aria-busy={loading} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-xl border border-line bg-sheet [scrollbar-width:thin] max-md:h-[calc(100dvh-14rem)] max-md:min-h-96 max-md:flex-none">
        <div ref={head} className="sticky top-0 z-20 border-b border-line bg-sheet">
          <div className={cx('grid border-b border-line', one && 'hidden')} style={cols}>
            <span aria-hidden />
            {days.map((day) => { const { weekday } = dateParts(noon(day)); return (
              <button key={day} type="button" onClick={() => onDay(day)} aria-label={`${longDate(noon(day))}${day === today ? ', hoy' : ''}, ver el día`} className="group/head flex min-w-0 items-center justify-center gap-1.5 border-l border-line py-1.5 text-muted -outline-offset-2 max-md:flex-col max-md:gap-0">
                <span className="text-xs">{weekday.slice(0, 3)}</span><span className={cx('tnum grid size-7 place-items-center rounded-full text-base font-semibold transition-colors duration-150', day === today ? 'bg-ink text-sheet' : cx(day < today ? 'text-muted' : 'text-ink', 'group-hover/head:bg-ink/6'))}>{Number(day.slice(8))}</span>
              </button>); })}
          </div>
          <div ref={strip} className="grid" style={cols}>
            <span className="py-1.5 pr-2 text-right text-xs leading-tight text-muted">Todo el día</span>
            {days.map((day) => (
              <div key={day} onClick={() => { if (day >= today) onSlot({ day, time: null, minutes: 0 }, true); }} className={cx('min-h-9 min-w-0 space-y-[3px] border-l border-line p-1', day < today ? 'bg-wash' : 'cursor-pointer transition-colors duration-150 hover:bg-brand-wash/50')}>
                {placed.filter((s) => s.day === day && !s.time).sort(byTime).map((s) => <Chip key={s.key} shown={s} now={now} roomy={false} lifted={drag?.key === s.key} onOpen={() => onOpen(s.key)} onToggle={() => s.item && onToggle(s.item)} onGrab={(e) => { if (canMove(s, now)) grab(e, { mode: 'move', shown: s, grab: 0 }); }} />)}
              </div>
            ))}
          </div>
        </div>
        <div ref={columns} className="relative grid" style={{ ...cols, height: HOUR * 24 }}>
          <div aria-hidden className="tnum relative text-xs text-muted">{HOURS.slice(1).map((h) => <span key={h} className={cx('absolute right-2 -translate-y-1/2 whitespace-nowrap', days.includes(today) && Math.abs(h * 60 - clock) < 14 && 'opacity-0')} style={{ top: h * HOUR }}>{timeName(toTime(h * 60)).replace(/\. m\./, 'm')}</span>)}
            {days.includes(today) ? <span className="absolute right-1 z-10 -translate-y-1/2 rounded bg-sheet px-1 font-semibold whitespace-nowrap text-bad" style={{ top: px(clock) }}>{timeName(toTime(clock)).replace(/ [ap]\. m\./, '')}</span> : null}</div>
          {days.map((day) => {
            const mine = placed.filter((s) => s.day === day && s.time), still = mine.filter((s) => s.key !== drag?.key), lane = lanes(still.map((s) => { const from = toMinutes(s.time!); return { from, to: Math.max(from + s.minutes, from + (SMALL / HOUR) * 60) }; }));
            return (
              <div key={day} data-day={day} className={cx('relative min-w-0 touch-pan-y border-l border-line select-none', day < today && 'bg-wash')} style={{ backgroundImage: 'linear-gradient(to bottom, var(--color-line) 1px, transparent 1px)', backgroundSize: `100% ${HOUR}px`, backgroundPosition: '0 -1px' }}
                onPointerDown={(e) => { if (e.target !== e.currentTarget || day < today) return; const on = spot({ x: e.clientX, y: e.clientY }); if (on) grab(e, { mode: 'draw', day, from: on.at }); }}
                onClick={(e) => { if (e.target !== e.currentTarget) return; const on = spot({ x: e.clientX, y: e.clientY }), slot = on && tapped(day, on.at, 0); if (slot && toMinutes(slot.time!) + 30 > (day === today ? clock : day < today ? 9999 : 0)) onSlot(slot); }}>
                {day === today ? <span aria-hidden className="pointer-events-none absolute inset-x-0 z-10 h-0.5 -translate-y-1/2 bg-bad before:absolute before:top-1/2 before:-left-1 before:size-2 before:-translate-y-1/2 before:rounded-full before:bg-bad" style={{ top: px(clock) }} /> : null}
                {[...still, ...mine.filter((s) => s.key === drag?.key)].map((s, i) => {
                  const { lane: at, of } = lane[i] ?? { lane: 0, of: 1 }, { draft, live, over, done, nolink, urgent } = stateOf(s, now), held = drag?.key === s.key, height = Math.max(SMALL, px(s.minutes) - 2), short = height < 40, echo = draft && s.key !== 'draft' && s.key !== 'trazo';
                  return (
                    <div key={s.key} data-item={s.key} onPointerDown={(e) => { if (!echo && canMove(s, now)) grab(e, { mode: 'move', shown: s, grab: ((e.clientY - e.currentTarget.getBoundingClientRect().top) / HOUR) * 60 }); }}
                      style={{ top: px(toMinutes(s.time!)) + 1, height, left: `calc(${(at / of) * 100}% + 2px)`, width: `calc(${100 / of}% - 5px)` }}
                      className={cx('@container absolute flex overflow-hidden rounded-md text-xs leading-tight transition-[box-shadow,background-color] duration-150 [-webkit-touch-callout:none]', lookOf(s, now), canMove(s, now) && !echo && 'cursor-grab', held && 'z-10 shadow-float!', echo && 'border border-dashed border-ink/40 bg-transparent! text-text!')}>
                      {s.kind === 'session' && !draft ? <span aria-hidden className={cx('my-0.5 ml-0.5 w-0.75 shrink-0 rounded-full', live ? 'bg-sheet' : over ? 'bg-ink/20' : urgent ? 'bg-warn' : 'bg-brand')} /> : null}
                      {s.kind === 'task' && s.item ? <span className="grid shrink-0 place-items-center pl-1.5"><Check done={Boolean(done)} title={s.title} onToggle={() => onToggle(s.item!)} className="size-3.5!" /></span> : null}
                      <button type="button" disabled={draft} aria-label={draft ? undefined : spoken(s, now)} title={urgent ? 'Falta el enlace' : undefined} onClick={() => onOpen(s.key)} className={cx('min-w-0 flex-1 cursor-[inherit] px-1.5 text-left', short ? 'flex items-center gap-1.5' : 'flex flex-col items-start justify-start py-1')}>
                        {s.title ? <span className={cx('font-medium [overflow-wrap:anywhere]', short ? 'truncate' : height > 88 ? 'line-clamp-3' : height > 60 ? 'line-clamp-2' : 'line-clamp-1', done && 'line-through')}>{s.title}</span> : null}
                        <span className={cx('tnum flex shrink-0 items-center gap-1', short && days.length > 1 && s.title && !held && 'hidden', !short && 'mt-0.5 max-w-full', urgent ? 'text-warn' : 'opacity-80')}><span className="truncate">{live ? 'En vivo, ' : ''}{slotName(s, s.kind)}{urgent && one ? ', falta el enlace' : ''}</span>{nolink ? <IconLinkOff size={13} aria-hidden className="hidden shrink-0 @min-[7.5rem]:block" /> : null}</span>
                      </button>
                      {s.kind === 'session' && !over && !echo && s.key !== 'trazo' ? <span aria-hidden title="Estirar" onPointerDown={(e) => { e.stopPropagation(); grab(e, { mode: 'stretch', shown: s, grab: 0 }); }} className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize pointer-coarse:h-3" /> : null}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
const pick = ({ day, time, minutes }: Slot): Slot => ({ day, time, minutes });
