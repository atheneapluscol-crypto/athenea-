'use client';
import type { LiveSession } from '@athenea/contracts';
import { IconCalendarPlus, IconChevronLeft, IconChevronRight, IconVideo } from '@tabler/icons-react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { plain } from '@/lib/copy';
import { canJoin, countdown, dateParts, dayKey, googleCalendar, isLive, longDate, monthGrid, monthName, monthOf, shiftMonth, timeRange, upcoming } from '@/lib/live';
import { Contact } from './channels';
import { DayLeaf } from './pieces';
import { Arrow, siteButton } from './parts';

const ROWS = 5;
const WEEK = [['L', 'Lunes'], ['M', 'Martes'], ['M', 'Miércoles'], ['J', 'Jueves'], ['V', 'Viernes'], ['S', 'Sábado'], ['D', 'Domingo']] as const;
const NAV = 'grid size-11 place-items-center rounded-full text-ink transition-colors duration-200 hover:bg-white disabled:text-line-strong disabled:hover:bg-transparent';

/** La página se guarda ya hecha: empieza con la hora en que se hizo y sigue con la de quien mira. */
function useNow(made: number) {
  const [now, setNow] = useState(made);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = setInterval(update, 20_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

const Status = ({ session, now, lead }: { session: LiveSession; now: number; lead?: ReactNode }) => (
  <p className="flex items-center gap-2.5 font-medium text-cyan"><span aria-hidden className={`size-2 rounded-full bg-cyan ${isLive(session, now) ? 'on-air' : ''}`} />{lead}{countdown(session, now)}</p>
);

function Month({ sessions, now, chosen, choose }: { sessions: LiveSession[]; now: number; chosen?: LiveSession; choose: (id: string) => void }) {
  const today = dayKey(now), chosenDay = chosen ? dayKey(chosen.startsAt) : today;
  const [month, setMonth] = useState(monthOf(chosenDay));
  // Elegir una sesión de otro mes lleva a ese mes
  useEffect(() => setMonth(monthOf(chosenDay)), [chosenDay]);
  const byDay = useMemo(() => Map.groupBy(sessions, (s) => dayKey(s.startsAt)), [sessions]);
  const first = monthOf(today), last = monthOf(dayKey(sessions.at(-1)?.startsAt ?? now));
  return (
    <div className="self-start rounded-3xl bg-ice p-4 sm:p-6 lg:sticky lg:top-24">
      <div className="flex items-center justify-between">
        <p aria-live="polite" className="pl-2 font-display text-item text-ink">{monthName(month)}</p>
        {first === last ? null : <div className="flex">
          <button type="button" aria-label="Mes anterior" disabled={month <= first} onClick={() => setMonth(shiftMonth(month, -1))} className={NAV}><IconChevronLeft size={20} aria-hidden /></button>
          <button type="button" aria-label="Mes siguiente" disabled={month >= last} onClick={() => setMonth(shiftMonth(month, 1))} className={NAV}><IconChevronRight size={20} aria-hidden /></button>
        </div>}
      </div>
      <table className="mt-3 w-full table-fixed border-collapse text-center">
        <thead><tr>{WEEK.map(([letter, name]) => <th key={name} scope="col" abbr={name} className="pb-1 text-sm font-normal text-muted">{letter}</th>)}</tr></thead>
        <tbody className="tnum">
          {Array.from({ length: Math.ceil(monthGrid(month).length / 7) }, (_, week) => (
            <tr key={week}>{Array.from({ length: 7 }, (_, i) => {
              const day = monthGrid(month)[week * 7 + i], on = day ? byDay.get(day) : undefined, number = day && Number(day.slice(8));
              return (
                <td key={i} className="p-0.5">
                  {on ? <button type="button" aria-pressed={day === chosenDay} aria-label={`${longDate(on[0]!.startsAt)}: ${on.map((s) => s.title).join(' y ')}`} onClick={() => choose(on[(on.findIndex((s) => s.id === chosen?.id) + 1) % on.length]!.id)} className="mx-auto grid aspect-square w-full max-w-11 place-items-center rounded-full bg-azure font-medium text-white transition-colors duration-200 hover:bg-ink aria-pressed:bg-ink aria-pressed:shadow-[0_0_0_2px_var(--color-ice),0_0_0_4px_var(--color-brand)]">{number}</button>
                    : <span aria-current={day === today ? 'date' : undefined} className={`mx-auto grid aspect-square w-full max-w-11 place-items-center rounded-full ${day === today ? 'border border-ink/45 text-ink' : day && day < today ? 'text-muted' : 'text-text'}`}>{number}</span>}
                </td>
              );
            })}</tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 pl-2 text-sm text-muted">Hora de Colombia.</p>
    </div>
  );
}

function Chosen({ session, now, node }: { session: LiveSession; now: number; node: RefObject<HTMLElement | null> }) {
  const open = canJoin(session, now);
  return (
    <article ref={node} aria-live="polite" className="tile-night relative scroll-mt-24 isolate overflow-hidden rounded-3xl bg-night p-6 text-mist lg:p-8">
      <div className="sm:pr-44 lg:pr-60">
        <Status session={session} now={now} lead={<span className="text-mist">Sesión en línea</span>} />
        <h3 className="mt-4 max-w-[22ch] font-display text-part text-balance [overflow-wrap:anywhere] text-white">{plain(session.title)}</h3>
        <p className="tnum mt-4 text-lead text-white">{longDate(session.startsAt)}, <span className="whitespace-nowrap">{timeRange(session)}</span></p>
        {session.host ? <p className="mt-1">Con {session.host}</p> : null}
        {session.description ? <p className="mt-4 max-w-[52ch] whitespace-pre-line text-pretty">{plain(session.description)}</p> : null}
      </div>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {open && session.joinUrl ? <a href={session.joinUrl} target="_blank" rel="noopener" className={siteButton('cyan')}><IconVideo size={20} aria-hidden />Entrar a la sesión</a> : (
          <>
            <a href={googleCalendar(session)} target="_blank" rel="noopener" className={siteButton('cyan')}><IconCalendarPlus size={20} aria-hidden />Agregar a Google Calendar</a>
            <a href={`/sesiones/${session.id}`} className={siteButton('outline-dark')}><IconCalendarPlus size={20} aria-hidden />iPhone u Outlook</a>
          </>
        )}
      </div>
      <p className="mt-4 text-sm">{!session.joinUrl ? 'Publicaremos aquí el enlace para entrar.' : open ? 'Es una videollamada. No necesitas cuenta.' : 'El enlace para entrar queda en tu calendario, y aparece aquí 15 minutos antes.'}</p>
      <DayLeaf {...dateParts(session.startsAt)} className="absolute -right-8 -bottom-8 -z-1 w-56 max-sm:hidden lg:-right-6 lg:w-68" />
    </article>
  );
}

/** Mientras no hay ninguna con fecha: el calendario sigue ahí, y se puede preguntar. */
const Soon = ({ now }: { now: number }) => (
  <article className="tile-night relative isolate flex flex-col items-start overflow-hidden rounded-3xl bg-night p-6 text-mist lg:p-8">
    <p>Sesión en línea</p>
    <h3 className="mt-4 max-w-[18ch] font-display text-part text-balance text-white sm:max-w-[16ch]">Pronto anunciamos la próxima</h3>
    <p className="mt-4 max-w-[44ch] text-pretty sm:pr-44 lg:pr-0">En cada sesión aprendes a vender con el equipo de ATHENEA+. Cuando tenga fecha, aquí sale el día, la hora y cómo entrar.</p>
    <div className="mt-auto pt-8"><Contact message="Hola ATHENEA+, ¿cuándo es la próxima sesión en línea?" className={siteButton('cyan')}>Preguntar por la próxima</Contact></div>
    <DayLeaf month={dateParts(now).month} className="absolute -right-8 -bottom-8 -z-1 w-56 max-sm:hidden lg:-right-6 lg:w-68" />
  </article>
);

/** El calendario del mes, siempre a la vista; la sesión que se señala y las que siguen. */
export function Live({ sessions, made }: { sessions: LiveSession[]; made: number }) {
  const now = useNow(made);
  const next = upcoming(sessions, now);
  const [picked, setPicked] = useState<string>();
  const [all, setAll] = useState(false);
  const tile = useRef<HTMLElement>(null);
  // En celular la ficha queda lejos del calendario o de la lista: elegir lleva hasta ella
  const choose = (id: string) => {
    setPicked(id);
    const box = tile.current?.getBoundingClientRect();
    if (box && (box.top < 0 || box.top > innerHeight * 0.6)) tile.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const chosen = next.find((s) => s.id === picked) ?? next[0];
  const rows = all ? next : next.slice(0, ROWS);
  return (
    <section id="sesiones" aria-labelledby="titulo-sesiones" className="mb-20 md:mb-28">
      <h2 id="titulo-sesiones" className="sr-only">Sesiones en línea</h2>
      <div className="grid gap-5 lg:grid-cols-3">
        <Month sessions={next} now={now} chosen={chosen} choose={choose} />
        <div className={`min-w-0 lg:col-span-2 ${chosen ? '' : 'grid'}`}>
          {chosen ? <Chosen session={chosen} now={now} node={tile} /> : <Soon now={now} />}
          {next.length > 1 ? (
            <ol className="mt-3 divide-y divide-line">
              {rows.map((s) => {
                const { day, weekday, month } = dateParts(s.startsAt);
                return (
                  <li key={s.id}>
                    <button type="button" aria-pressed={s.id === chosen?.id} onClick={() => choose(s.id)} className="group grid w-full grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-x-4 py-4 text-left sm:grid-cols-[6rem_minmax(0,1fr)_auto]">
                      <span className="tnum"><span className="block font-display text-piece text-ink group-aria-pressed:text-brand">{day}</span><span className="block text-sm text-muted">{weekday.slice(0, 3)}, {month.slice(0, 3)}</span></span>
                      <span className="min-w-0"><span className="block font-display text-item text-ink transition-colors duration-200 group-hover:text-brand group-aria-pressed:text-brand">{plain(s.title)}</span><span className="tnum block text-muted"><span className="whitespace-nowrap">{timeRange(s)}</span>{s.host ? `, con ${s.host}` : ''}</span></span>
                      <IconChevronRight size={20} aria-hidden className="text-muted" />
                    </button>
                  </li>
                );
              })}
            </ol>
          ) : null}
          {next.length > rows.length ? <button type="button" onClick={() => setAll(true)} className={siteButton('outline', 'mt-3')}>Ver las otras {next.length - rows.length}</button> : null}
        </div>
      </div>
    </section>
  );
}

/** En la portada: solo la que sigue. */
export function NextLive({ sessions, made }: { sessions: LiveSession[]; made: number }) {
  const now = useNow(made), session = upcoming(sessions, now)[0];
  if (!session) return null;
  return (
    <Link href="/capacitaciones#sesiones" className="group mt-10 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-3xl bg-night/45 p-4 transition-colors duration-200 hover:bg-night/70 md:mt-14 md:gap-7 md:p-6 lg:w-[calc(66.666%-1.75rem)]">
      <DayLeaf {...dateParts(session.startsAt)} className="w-16 md:w-28" />
      <span className="min-w-0"><Status session={session} now={now} /><span className="mt-1.5 block font-display text-piece text-balance text-white">{plain(session.title)}</span><span className="tnum mt-1.5 block text-white/85">Sesión en línea, <span className="whitespace-nowrap">{timeRange(session)}</span></span></span>
      <Arrow />
    </Link>
  );
}
