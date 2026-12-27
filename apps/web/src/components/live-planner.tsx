'use client';
import { LiveSessionInput, type LiveSession } from '@athenea/contracts';
import { IconCalendarPlus, IconChevronLeft, IconChevronRight, IconCopy, IconExternalLink, IconLink, IconLinkOff, IconPlus, IconTrash, IconX } from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState, type DragEvent } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { plain } from '@/lib/copy';
import { useSave, useUnsavedGuard, without } from '@/lib/hooks';
import { addDays, countdown, dateParts, dayKey, fromField, isLive, longDate, monthGrid, monthName, monthOf, onDay, parseTime, platform, shiftMonth, timeName, timeRange, toField, upcoming } from '@/lib/live';
import { LeaveDialog, useSubmitKey } from './leave';
import { Picker } from './picker';
import { DayLeaf } from './site/pieces';
import { Badge, Button, Confirm, Failed, Field, Input, Skeleton, Textarea, buttonClass, cx } from './ui';

const LENGTHS = [30, 45, 60, 90, 120, 180], REPEATS = [1, 2, 3, 4, 6, 8, 12], SOON = 2 * 86_400_000, PAST = 8;
const WEEK = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const HOURS = Array.from({ length: 32 }, (_, i) => `${String(6 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const length = (m: number) => (m < 60 ? `${m} minutos` : `${String(m / 60).replace('.', ',')} ${m === 60 ? 'hora' : 'horas'}`);
const DRAG = 'application/x-athenea-session';

interface Form { title: string; day: string; time: string; minutes: number; weeks: number; joinUrl: string; host: string; description: string }
const EMPTY: Form = { title: '', day: '', time: '19:00', minutes: 60, weeks: 1, joinUrl: '', host: '', description: '' };
const from = (s: LiveSession): Form => ({ title: s.title, day: dayKey(s.startsAt), time: toField(s.startsAt).slice(11), minutes: s.minutes, weeks: 1, joinUrl: s.joinUrl ?? '', host: s.host ?? '', description: s.description ?? '' });
const startOf = (f: Pick<Form, 'day' | 'time'>) => fromField(`${f.day}T${f.time}`);
const asBody = (s: LiveSession, startsAt = s.startsAt) => ({ title: s.title, description: s.description, host: s.host, minutes: s.minutes, joinUrl: s.joinUrl, startsAt });

/** Qué está abierto al lado del calendario: nada, una sesión o una nueva. */
type Open = { id?: string; saved: Form } | null;

/** El calendario es la herramienta: se toca un día para programar y se arrastra una sesión para cambiarla de fecha. */
export function LivePlanner() {
  const client = useQueryClient(), router = useRouter();
  const { data, error, refetch } = useQuery({ queryKey: ['live'], queryFn: () => api<LiveSession[]>('/admin/training/live'), refetchInterval: 60_000 });
  const now = Date.now(), today = dayKey(now), all = useMemo(() => data ?? [], [data]), next = upcoming(all, now);
  const [month, setMonth] = useState(monthOf(today));
  const [open, setOpen] = useState<Open>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [leaving, setLeaving] = useState<string>();
  const [deleting, setDeleting] = useState(false);
  const side = useRef<HTMLDivElement>(null);
  const dirty = Boolean(open) && JSON.stringify(form) !== JSON.stringify(open!.saved);
  useUnsavedGuard(dirty, setLeaving);

  const show = (saved: Form, id?: string) => {
    setOpen({ id, saved }); setForm(saved); setErrors({}); setMonth(monthOf(saved.day));
    // En celular la ficha queda debajo del calendario
    requestAnimationFrame(() => { const box = side.current?.getBoundingClientRect(); if (box && box.top > innerHeight * 0.7) side.current!.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
  };
  /** `to`: una dirección del panel, "dia:2027-01-07", "sesion:<id>", "igual:<id>" o "" para cerrar. */
  const go = (to: string) => {
    if (to.startsWith('/')) return router.push(to);
    const at = to.indexOf(':'), kind = to.slice(0, at), value = to.slice(at + 1), session = all.find((s) => s.id === value);
    if (kind === 'dia') {
      // La hora, la duración y quien la dicta suelen repetirse de una a otra
      const like = [...all].sort((a, b) => b.id.localeCompare(a.id))[0];
      show({ ...EMPTY, ...(like ? { time: from(like).time, minutes: like.minutes, host: like.host ?? '' } : {}), day: value });
    } else if (kind === 'sesion' && session) show(from(session), session.id);
    else if (kind === 'igual' && session) show({ ...from(session), day: [1, 2, 3, 4, 5, 6, 7].map((n) => addDays(today, n)).find((d) => new Date(d).getUTCDay() === new Date(dayKey(session.startsAt)).getUTCDay())! });
    else setOpen(null);
  };
  const ask = (to: string) => (dirty ? setLeaving(to) : go(to));
  const patch = (change: Partial<Form>) => { setForm((f) => ({ ...f, ...change })); setErrors((e) => without(e, change)); };

  const save = useSave(({ sent }: { sent: Form; to?: string }) => {
    const { day: _, time: __, weeks, ...rest } = sent;
    return api(`/admin/training/live${open?.id ? `/${open.id}` : ''}`, { method: open?.id ? 'PUT' : 'POST', body: { ...rest, joinUrl: sent.joinUrl.trim() || null, startsAt: startOf(sent), ...(open?.id ? {} : { weeks }) } });
  }, { refresh: ['live'], onSuccess: (_, { sent, to }) => {
    toast.success(open?.id ? 'Sesión guardada' : sent.weeks > 1 ? `${sent.weeks} sesiones programadas` : 'Sesión programada', { description: sent.joinUrl.trim() ? undefined : 'Acuérdate de ponerle el enlace antes de ese día.' });
    setOpen(null); if (to) go(to);
  } });
  const remove = useSave((id: string) => api(`/admin/training/live/${id}`, { method: 'DELETE' }), { done: 'Sesión eliminada', refresh: ['live'], onSuccess: () => { setDeleting(false); setOpen(null); } });
  const submit = (to?: string) => {
    if (save.isPending) return;
    const result = LiveSessionInput.safeParse({ ...form, joinUrl: form.joinUrl.trim() || null, startsAt: startOf(form) }), found: Record<string, string> = {};
    if (!result.success) for (const issue of result.error.issues) found[String(issue.path[0])] ??= issue.path[0] === 'joinUrl' ? 'Pega el enlace completo, que empiece por https://' : issue.message;
    if (!form.title.trim()) found.title = 'Escribe el título';
    setErrors(found);
    if (Object.keys(found).length) { toast.error(Object.values(found)[0]!); requestAnimationFrame(() => side.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()); } else save.mutate({ sent: form, to });
  };
  useSubmitKey(() => { if (open && (dirty || !open.id) && !leaving && !deleting) submit(); });

  const move = async (s: LiveSession, day: string) => {
    if (day === dayKey(s.startsAt)) return;
    if (open?.id === s.id) return patch({ day });
    const send = async (startsAt: string) => {
      await client.cancelQueries({ queryKey: ['live'] });
      client.setQueryData<LiveSession[]>(['live'], (list) => list?.map((x) => (x.id === s.id ? { ...x, startsAt: new Date(startsAt).toISOString() } : x)));
      try { await api(`/admin/training/live/${s.id}`, { method: 'PUT', body: asBody(s, startsAt) }); return true; } catch (cause) { toast.error((cause as Error).message); return false; } finally { void client.invalidateQueries({ queryKey: ['live'] }); }
    };
    if (await send(onDay(s.startsAt, day))) toast.success(`Pasó al ${longDate(onDay(s.startsAt, day)).toLowerCase()}`, { action: { label: 'Deshacer', onClick: () => void send(s.startsAt) } });
  };

  if (error && !data) return <Failed error={error} retry={() => void refetch()} />;
  const missing = next.filter((s) => !s.joinUrl), soon = missing.find((s) => new Date(s.startsAt).getTime() - now < SOON);
  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-xl tracking-[-0.015em]">Sesiones en línea</h1>
          {data ? <p className="mt-1 text-muted">{soon ? <span className="font-medium text-warn">{countdown(soon, now)} es “{soon.title}” y todavía no tiene enlace para entrar.</span> : next[0] ? 'Salen en el calendario de Capacitaciones, y la próxima también en la portada.' : 'No hay ninguna programada, así que el calendario no sale en la página. Toca un día para programar la primera.'}</p> : null}
        </div>
        <Button variant="primary" onClick={() => ask(`dia:${open && !open.id ? form.day : addDays(today, 1)}`)}><IconPlus size={16} aria-hidden />Programar sesión</Button>
      </header>
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-x-9 gap-y-8 xl:grid-cols-[minmax(0,1fr)_21.5rem]">
        <Month month={month} setMonth={setMonth} today={today} now={now} sessions={all} loading={!data} open={open} form={form}
          onDay={(day) => (open ? patch({ day }) : go(`dia:${day}`))} onSession={(id) => { if (id !== open?.id) ask(`sesion:${id}`); }} onMove={(id, day) => { const s = all.find((x) => x.id === id); if (s) void move(s, day); }} />
        <div ref={side} className="min-w-0 scroll-mt-4 xl:sticky xl:top-6 xl:self-start">
          {open ? <Sheet key={open.id ?? 'nueva'} session={all.find((s) => s.id === open.id)} form={form} errors={errors} sessions={all} now={now} dirty={dirty} saving={save.isPending} patch={patch} onClose={() => ask('')} onSave={() => submit()} onDelete={() => setDeleting(true)} onAgain={() => ask(`igual:${open.id}`)} />
            : data ? <Agenda sessions={all} next={next} now={now} onOpen={(id) => go(`sesion:${id}`)} /> : <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}</div>}
        </div>
      </div>
      <LeaveDialog to={leaving === undefined ? undefined : leaving || ' '} name={form.title.trim() || 'La sesión'} onStay={() => setLeaving(undefined)} onDiscard={(to) => { setLeaving(undefined); setOpen(null); go(to.trim()); }} onSave={(to) => { setLeaving(undefined); submit(to.trim()); }} />
      <Confirm open={deleting} title={`¿Eliminar ${open?.saved.title ?? ''}?`} action="Eliminar" loading={remove.isPending} onClose={() => setDeleting(false)} onConfirm={() => { if (open?.id) remove.mutate(open.id); }}>Sale del calendario enseguida. A quien ya la agregó al suyo no le avisa: escríbeles si la cancelas.</Confirm>
    </>
  );
}

function Month({ month, setMonth, today, now, sessions, loading, open, form, onDay: pick, onSession, onMove }: {
  month: string; setMonth: (month: string) => void; today: string; now: number; sessions: LiveSession[]; loading: boolean; open: Open; form: Form; onDay: (day: string) => void; onSession: (id: string) => void; onMove: (id: string, day: string) => void;
}) {
  const [over, setOver] = useState<string>();
  const grid = monthGrid(month), byDay = Map.groupBy(sessions.filter((s) => s.id !== open?.id), (s) => dayKey(s.startsAt));
  // Las últimas casillas son los primeros días del otro mes; a fin de mes va una semana más, que es la que se está programando
  const tail = (7 - (grid.length % 7)) % 7 + (month === monthOf(today) && shiftMonth(month, 1) === monthOf(addDays(today, 7)) ? 7 : 0);
  const cells = [...grid, ...Array.from({ length: tail }, (_, i) => addDays(grid.at(-1)!, i + 1))];
  // La que se está escribiendo se ve en su día, con las semanas que se repetiría
  const drafts = open ? Array.from({ length: form.weeks }, (_, i) => addDays(form.day, i * 7)) : [];
  const drag = (day: string) => ({
    onDragOver: (e: DragEvent) => { if (e.dataTransfer.types.includes(DRAG) && day >= today) { e.preventDefault(); setOver(day); } },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((d) => (d === day ? undefined : d)); },
    onDrop: (e: DragEvent) => { e.preventDefault(); setOver(undefined); const id = e.dataTransfer.getData(DRAG); if (id) onMove(id, day); },
  });
  return (
    <section aria-label="Calendario" className="min-w-0">
      <div className="mb-3 flex h-9 items-center gap-1">
        <h2 aria-live="polite" className="mr-auto text-lg">{monthName(month)}</h2>
        {month === monthOf(today) ? null : <Button size="sm" variant="ghost" onClick={() => setMonth(monthOf(today))}>Hoy</Button>}
        <Button variant="ghost" size="icon" aria-label="Mes anterior" title="Mes anterior" onClick={() => setMonth(shiftMonth(month, -1))}><IconChevronLeft size={18} /></Button>
        <Button variant="ghost" size="icon" aria-label="Mes siguiente" title="Mes siguiente" onClick={() => setMonth(shiftMonth(month, 1))}><IconChevronRight size={18} /></Button>
      </div>
      <div aria-hidden className="grid grid-cols-7 pb-1.5 text-xs text-muted">{WEEK.map((d) => <span key={d} className="px-2 max-md:text-center">{d}</span>)}</div>
      <ol aria-busy={loading} className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-line bg-line">
        {cells.map((day, i) => {
          if (!day) return <li key={`x${i}`} aria-hidden className="bg-wash" />;
          const past = day < today, on = byDay.get(day) ?? [], draft = drafts.indexOf(day), number = Number(day.slice(8)), only = !open && on.length ? on[0]! : undefined, date = longDate(fromField(`${day}T12:00`)), chosen = open && form.day === day;
          return (
            <li key={day} {...drag(day)} className={cx('group/day relative min-h-13 md:min-h-29', past ? 'bg-wash' : 'bg-sheet', over === day && 'bg-brand-wash! shadow-[inset_0_0_0_2px_var(--color-brand)]')}>
              {past ? null : <button type="button" aria-label={open ? `Pasarla al ${date.toLowerCase()}` : `Programar el ${date.toLowerCase()}`} aria-pressed={open ? Boolean(chosen) : undefined} onClick={() => { if (only && matchMedia('(width < 48rem)').matches) onSession(only.id); else pick(day); }} className="absolute inset-0 -outline-offset-2 transition-colors duration-150 hover:bg-brand-wash/60"><IconPlus size={16} aria-hidden className={cx('absolute top-2 right-2 text-brand opacity-0 transition-opacity duration-150 group-hover/day:opacity-100 max-md:hidden', Boolean(open) && 'hidden')} /></button>}
              <span className={cx('tnum pointer-events-none relative m-1 grid size-7 place-items-center rounded-full max-md:mx-auto', day === today ? 'bg-ink font-semibold text-white' : past || monthOf(day) !== month ? 'text-muted' : 'text-ink')}>{number}{number === 1 && monthOf(day) !== month ? <span className="absolute left-full max-md:hidden">{monthName(day).slice(0, 3).toLowerCase()}</span> : null}{day === today ? <span className="sr-only">, hoy</span> : null}</span>
              <div className="pointer-events-none relative space-y-1 px-1 pb-1 max-md:flex max-md:justify-center max-md:gap-0.5 max-md:space-y-0">
                {on.map((s) => <Chip key={s.id} session={s} now={now} onOpen={() => onSession(s.id)} />)}
                {draft < 0 ? null : <span className={cx('block rounded-md px-1.5 py-1 text-xs leading-tight max-md:size-2 max-md:rounded-full max-md:p-0', draft ? 'border border-dashed border-ink/40 text-text' : 'bg-ink text-white')}><span className="max-md:sr-only"><span className="tnum block">{timeName(form.time)}</span><span className="line-clamp-2 font-medium [overflow-wrap:anywhere]">{form.title.trim() || (open?.id ? 'Sin título' : 'Nueva sesión')}</span></span></span>}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="mt-2.5 text-xs text-muted">Hora de Colombia.<span className="max-md:hidden pointer-coarse:hidden"> Arrastra una sesión a otro día para cambiarla de fecha.</span></p>
    </section>
  );
}

function Chip({ session: s, now, onOpen }: { session: LiveSession; now: number; onOpen: () => void }) {
  const over = !upcoming([s], now).length, live = isLive(s, now), nolink = !over && !s.joinUrl;
  return (
    <button type="button" draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData(DRAG, s.id); }} onClick={onOpen} aria-label={`Abrir ${s.title}, ${longDate(s.startsAt).toLowerCase()}, ${timeRange(s)}${nolink ? ', falta el enlace' : ''}`} title={nolink ? 'Falta el enlace' : undefined}
      className={cx('pointer-events-auto block w-full cursor-grab rounded-md px-1.5 py-1 text-left text-xs leading-tight transition-colors duration-150 active:cursor-grabbing max-md:pointer-events-none max-md:size-2 max-md:rounded-full max-md:p-0', live ? 'bg-brand text-white' : over ? 'bg-ink/6 text-muted hover:bg-ink/10' : nolink ? 'bg-warn-wash text-ink hover:shadow-[0_0_0_1.5px_var(--color-warn)] max-md:bg-warn' : 'bg-brand-wash text-ink hover:shadow-[0_0_0_1.5px_var(--color-brand)] max-md:bg-brand')}>
      <span className="max-md:sr-only"><span className={cx('tnum flex items-center justify-between', nolink && 'text-warn')}>{live ? 'En vivo' : timeName(toField(s.startsAt).slice(11))}{nolink ? <IconLinkOff size={13} aria-hidden /> : null}</span><span className="line-clamp-2 font-medium [overflow-wrap:anywhere]">{s.title}</span></span>
    </button>
  );
}

function Agenda({ sessions, next, now, onOpen }: { sessions: LiveSession[]; next: LiveSession[]; now: number; onOpen: (id: string) => void }) {
  const [past, setPast] = useState(false);
  const old = sessions.filter((s) => !next.includes(s)).sort((a, b) => b.startsAt.localeCompare(a.startsAt)).slice(0, PAST);
  const row = (s: LiveSession, over = false) => {
    const { day, weekday, month } = dateParts(s.startsAt);
    return (
      <li key={s.id}>
        <button type="button" onClick={() => onOpen(s.id)} aria-label={`Editar ${s.title}`} className="group grid w-full grid-cols-[3.25rem_minmax(0,1fr)] gap-x-3 border-t border-line py-3 text-left -outline-offset-2">
          <span className="tnum whitespace-nowrap"><span className={cx('block text-lg leading-6 font-semibold', over ? 'text-muted' : 'text-ink')}>{day}</span><span className="block text-xs text-muted">{weekday.slice(0, 3)}, {month.slice(0, 3)}</span></span>
          <span className="min-w-0"><span className={cx('line-clamp-2 leading-snug font-medium [overflow-wrap:anywhere] group-hover:text-brand', over ? 'text-muted' : 'text-ink')}>{s.title}</span><span className="tnum block text-muted">{timeRange(s)}{s.host ? `, con ${s.host}` : ''}</span>
            {over ? null : isLive(s, now) ? <span className="mt-1.5 block"><Badge tone="ok">En vivo ahora</Badge></span> : s.joinUrl ? null : <span className="mt-1.5 block"><Badge tone="warn">Falta el enlace</Badge></span>}</span>
        </button>
      </li>
    );
  };
  return (
    <section aria-label="Agenda">
      <h2 className="mb-3 flex h-9 items-center text-base">Las que vienen</h2>
      {next.length ? <ol>{next.map((s) => row(s))}</ol> : <p className="border-t border-line py-4 text-muted">Ninguna por ahora.</p>}
      {old.length ? <div className="border-t border-line pt-2"><Button size="sm" variant="ghost" className="-ml-3" aria-expanded={past} onClick={() => setPast(!past)}>{past ? 'Ocultar las que ya pasaron' : 'Ver las que ya pasaron'}</Button>{past ? <ol className="mt-2">{old.map((s) => row(s, true))}</ol> : null}</div> : null}
    </section>
  );
}

function Sheet({ session, form, errors, sessions, now, dirty, saving, patch, onClose, onSave, onDelete, onAgain }: {
  session?: LiveSession; form: Form; errors: Record<string, string>; sessions: LiveSession[]; now: number; dirty: boolean; saving: boolean; patch: (change: Partial<Form>) => void; onClose: () => void; onSave: () => void; onDelete: () => void; onAgain: () => void;
}) {
  const startsAt = startOf(form), draft = { startsAt, minutes: form.minutes }, over = !upcoming([draft], now).length;
  const begins = new Date(startsAt).getTime(), clash = sessions.find((s) => s.id !== session?.id && new Date(s.startsAt).getTime() < begins + form.minutes * 60_000 && begins < new Date(s.startsAt).getTime() + s.minutes * 60_000);
  const hosts = [...new Set(sessions.flatMap((s) => s.host ?? []))], usual = [...sessions].sort((a, b) => b.id.localeCompare(a.id)).find((s) => s.joinUrl && s.id !== session?.id)?.joinUrl;
  const where = platform(form.joinUrl);
  const [wrongTime, setWrongTime] = useState(false);
  const setTime = (text: string) => { const time = /^\d\d:\d\d$/.test(text) ? text : parseTime(text); setWrongTime(!time); if (time) patch({ time }); };
  return (
    <section aria-label={session ? 'Sesión' : 'Nueva sesión'} className="rounded-xl bg-wash p-5 max-sm:-mx-2">
      <div className="mb-4 flex min-h-9 items-center gap-2">
        <h2 className="mr-auto text-base">{session ? over && !dirty ? 'Ya terminó' : 'Sesión en línea' : 'Nueva sesión'}</h2>
        {session ? <><Button variant="ghost" size="icon" aria-label="Programar otra igual" title="Programar otra igual" onClick={onAgain}><IconCopy size={16} /></Button><Button variant="ghost" size="icon" aria-label="Eliminar la sesión" title="Eliminar" onClick={onDelete}><IconTrash size={16} /></Button></> : null}
        <Button variant="ghost" size="icon" aria-label="Cerrar" title="Cerrar" className="-mr-2" onClick={onClose}><IconX size={18} /></Button>
      </div>
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSave(); }}>
        <Field label="Título" error={errors.title}>{(p) => <Textarea {...p} autoFocus={!session} rows={1} maxLength={160} placeholder="Cómo vender planes de hogar" value={form.title} onChange={(e) => patch({ title: e.target.value.replace(/\n/g, ' ') })} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} className="field-sizing-content min-h-0! resize-none! py-2! text-lg! leading-snug font-semibold" />}</Field>
        <div>
          <p className="font-medium text-ink">Día</p>
          <div className="mt-0.5 flex items-center"><p role="status" className="tnum mr-auto text-ink">{longDate(startsAt)}{form.day.slice(0, 4) === dayKey(now).slice(0, 4) ? '' : ` de ${form.day.slice(0, 4)}`}</p>
            <Button variant="ghost" size="icon" aria-label="Un día antes" title="Un día antes" disabled={form.day <= dayKey(now)} onClick={() => patch({ day: addDays(form.day, -1) })}><IconChevronLeft size={18} /></Button><Button variant="ghost" size="icon" aria-label="Un día después" title="Un día después" className="-mr-2" onClick={() => patch({ day: addDays(form.day, 1) })}><IconChevronRight size={18} /></Button></div>
          <p className="text-xs text-muted">Para cambiarlo, toca otro día en el calendario.</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Hora" error={wrongTime ? 'Escríbela como 7:15 pm' : undefined}>{(p) => <Picker id={p.id} label="Hora" custom invalid={wrongTime} value={form.time} options={[...new Set([...HOURS, form.time])].sort().map((h) => ({ value: h, label: timeName(h) }))} onChange={setTime} />}</Field>
          <Field label="Duración">{(p) => <Picker id={p.id} label="Duración" align="right" value={String(form.minutes)} options={[...new Set([...LENGTHS, form.minutes])].sort((a, b) => a - b).map((m) => ({ value: String(m), label: length(m) }))} onChange={(m) => patch({ minutes: Number(m) })} />}</Field>
        </div>
        {clash ? <p className="text-xs font-medium text-warn">A esa hora ya está “{clash.title}”.</p> : null}
        {session ? null : <Field label="Repetir" hint={form.weeks > 1 ? `La última, el ${longDate(fromField(`${addDays(form.day, (form.weeks - 1) * 7)}T12:00`)).toLowerCase()}.` : undefined}>{(p) => <Picker id={p.id} label="Repetir" value={String(form.weeks)} options={REPEATS.map((n) => ({ value: String(n), label: n === 1 ? 'Solo esta vez' : `Cada semana, ${n} veces` }))} onChange={(n) => patch({ weeks: Number(n) })} />}</Field>}
        <div>
          <Field label="Enlace para entrar" error={errors.joinUrl} hint={form.joinUrl.trim() ? where ? `Es por ${where}. Aparece en la página 15 minutos antes.` : undefined : 'Puedes ponerlo después.'}>{(p) => <span className="relative block"><IconLink size={16} aria-hidden className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" /><Input {...p} type="url" spellCheck={false} maxLength={2000} placeholder="https://meet.google.com/…" value={form.joinUrl} onFocus={(e) => e.target.select()} onChange={(e) => patch({ joinUrl: e.target.value })} className="bg-sheet pl-9!" /></span>}</Field>
          {form.joinUrl.trim() ? where ? <a href={form.joinUrl} target="_blank" rel="noopener" className={cx(buttonClass({ variant: 'ghost', size: 'sm' }), 'mt-1 -ml-3')}><IconExternalLink size={16} aria-hidden />Probar el enlace</a> : null : (
            <div className="mt-1 -ml-3 flex flex-wrap"><a href="https://meet.new" target="_blank" rel="noopener" className={buttonClass({ variant: 'ghost', size: 'sm' })}><IconExternalLink size={16} aria-hidden />Crear en Meet</a>{usual ? <Button size="sm" variant="ghost" title={usual} onClick={() => patch({ joinUrl: usual })}><IconCopy size={16} aria-hidden />Usar el último</Button> : null}</div>
          )}
        </div>
        <Field label="Quién la dicta">{(p) => (hosts.length ? <Picker id={p.id} label="Quién la dicta" custom value={form.host} placeholder="Sin nombre" options={[{ value: '', label: 'Sin nombre' }, ...hosts.map((h) => ({ value: h, label: h }))]} onChange={(host) => patch({ host })} /> : <Input {...p} maxLength={120} value={form.host} onChange={(e) => patch({ host: e.target.value })} className="bg-sheet" />)}</Field>
        <Field label="De qué se trata" error={errors.description}>{(p) => <Textarea {...p} rows={2} maxLength={2000} value={form.description} onChange={(e) => patch({ description: e.target.value })} className="field-sizing-content max-h-52 min-h-16! bg-sheet" />}</Field>
        {over ? null : <figure>
          <figcaption className="mb-1.5 font-medium text-ink">Así se ve en la portada</figcaption>
          <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-3.5 rounded-2xl bg-night p-3.5"><DayLeaf {...dateParts(startsAt)} /><div className="min-w-0"><p className="flex items-center gap-1.5 text-xs font-medium text-cyan"><span aria-hidden className="size-1.5 rounded-full bg-current" />{countdown(draft, now)}</p><p className="mt-1 line-clamp-3 text-base leading-tight font-medium text-white [overflow-wrap:anywhere]">{plain(form.title) || 'El título de la sesión'}</p><p className="tnum mt-1 text-xs text-mist">{timeRange(draft)}</p></div></div>
        </figure>}
        <div className="sticky bottom-0 -mx-5 -mb-5 flex items-center gap-2 rounded-b-xl border-t border-line bg-wash px-5 py-3">
          <p role="status" className="mr-auto text-xs text-muted">{session ? dirty ? 'Cambios sin guardar' : 'Todo guardado' : null}</p>
          <Button type="submit" variant="primary" loading={saving} disabled={Boolean(session) && !dirty} title="Ctrl + Enter">{session ? 'Guardar cambios' : <><IconCalendarPlus size={16} aria-hidden />Programar{form.weeks > 1 ? ` las ${form.weeks}` : ''}</>}</Button>
        </div>
      </form>
    </section>
  );
}
