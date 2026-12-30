'use client';
import { LiveSessionInput, type AdminLiveSession, type Task } from '@athenea/contracts';
import { IconChevronLeft, IconChevronRight, IconPlus } from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast, type ExternalToast } from 'sonner';
import { VIEWS, byTime, daysOf, isDay, rangeTitle, sessionItem, startOf, stepDay, taskItem, type Item, type Slot, type View } from '@/lib/agenda';
import { api } from '@/lib/api';
import { useUnsavedGuard, without } from '@/lib/hooks';
import { inTurn, saveShown } from '@/lib/shown';
import { addDays, countdown, dayKey, longDate, monthOf, toField, upcoming } from '@/lib/live';
import { useTaste } from '@/lib/taste';
import { LeaveDialog, useSubmitKey } from '../leave';
import { Button, Dialog, Failed, cx } from '../ui';
import { useMedia, useNow } from './drag';
import { fromItem, lastLink, later, wrote, type Draft, type Errors, type Form } from './form';
import { HoursView } from './hours';
import { MonthView } from './month';
import { MiniMonth, Segments, dayName, lengthName, slotName, type Shown } from './parts';
import { PeekCard } from './peek';
import { QuickCard } from './quick';
import { Sheet } from './sheet';
import { Side } from './side';

const NAMES: Record<View, string> = { mes: 'Mes', semana: 'Semana', dia: 'Día' }, KEYS: Record<string, View> = { m: 'mes', s: 'semana', d: 'dia' }, URGENT = 2 * 86_400_000;
const EMPTY: Omit<Form, 'day'> = { kind: 'session', title: '', time: '19:00', minutes: 60, weeks: 1, joinUrl: '', host: '', description: '', done: false };
/** Abajo, para no tapar los nombres de los días. */
const say = (text: string, more?: ExternalToast) => toast.success(text, { position: 'bottom-center', ...more });
type Scope = { title: string; act: string; run: (following: boolean) => void; count: number; danger?: boolean };

/** El calendario del panel: las sesiones que salen en la página y los pendientes, por mes, semana o día. */
export function Planner() {
  const client = useQueryClient(), pathname = usePathname(), params = useSearchParams();
  const live = useQuery({ queryKey: ['live'], queryFn: () => api<AdminLiveSession[]>('/admin/training/live'), refetchInterval: 60_000 }), notes = useQuery({ queryKey: ['tasks'], queryFn: () => api<Task[]>('/admin/tasks'), refetchInterval: 60_000 });
  const now = useNow(), today = dayKey(now), narrow = useMedia('(width < 48rem)');
  const home = useTaste().calendar, view = VIEWS.find((v) => v === params.get('vista')) ?? home, asked = params.get('dia'), day = isDay(asked) ? asked : today;
  const days = daysOf(view, day, narrow, today);
  const sessions = useMemo(() => live.data ?? [], [live.data]), items = useMemo(() => [...sessions.map(sessionItem), ...(notes.data ?? []).map(taskItem)], [sessions, notes.data]);
  const [draft, setDraft] = useState<Draft>(), [form, setForm] = useState<Form>({ ...EMPTY, day }), [errors, setErrors] = useState<Errors>({}), [saving, setSaving] = useState(false);
  const [peek, setPeek] = useState<{ key: string; from: 'item' | 'row' }>(), [leaving, setLeaving] = useState<() => void>(), [scope, setScope] = useState<Scope>();
  /** Tocar afuera cierra la tarjeta; ese mismo toque no crea nada. */
  const dismissed = useRef(0);
  const dirty = Boolean(draft) && wrote(form, draft!), hold = (then: () => void) => setLeaving(() => then);
  const goOn = useUnsavedGuard(dirty, (href) => hold(() => goOn(href)));

  const go = (change: { vista?: View; dia?: string }) => {
    const next = new URLSearchParams(window.location.search), to = { vista: view, dia: day, ...change };
    for (const [key, value, usual] of [['vista', to.vista, home], ['dia', to.dia, today]] as const) if (value === usual) next.delete(key); else next.set(key, value);
    window.history.replaceState(null, '', `${pathname}${next.size ? `?${next}` : ''}`);
  };
  const seen = (d: string) => { if (!days.includes(d) || (view === 'mes' && monthOf(d) !== monthOf(day))) go({ dia: d }); };
  // Mientras guarda no se cambia nada: la tarjeta está por cerrarse y se llevaría lo escrito
  const ask = (then: () => void) => { if (!saving) (dirty ? hold : (go: () => void) => go())(then); };
  const close = () => { setDraft(undefined); setPeek(undefined); setErrors({}); };
  const open = (saved: Form, rest: Omit<Draft, 'saved'>) => { setPeek(undefined); setDraft({ ...rest, saved }); setForm(saved); setErrors({}); seen(saved.day); };
  const patch = (change: Partial<Form>) => { if (saving) return; setForm((f) => ({ ...f, ...change })); setErrors((e) => without(e, change)); if (change.day) seen(change.day); };

  /** La hora, la duración y quien la dicta suelen repetirse de una a otra. */
  const usual = useMemo(() => { const last = [...sessions].sort((a, b) => b.id.localeCompare(a.id))[0]; return last ? { time: toField(last.startsAt).slice(11), minutes: last.minutes, host: last.host ?? '' } : { time: '19:00', minutes: 60, host: '' }; }, [sessions]);
  const create = (slot: Slot, drawn = false) => {
    if (performance.now() - dismissed.current < 400) return;
    // Con algo a medio escribir, tocar otro lugar lo pasa para allá
    if (draft) return patch({ day: slot.day, ...(slot.time ? { time: slot.time, ...(drawn && form.kind === 'session' ? { minutes: slot.minutes } : {}) } : drawn && form.kind === 'task' ? { time: null } : {}) });
    const kind = drawn && !slot.time ? 'task' : 'session';
    open({ ...EMPTY, ...usual, kind, day: slot.day, time: slot.time ?? (kind === 'task' ? null : usual.time), minutes: slot.minutes || usual.minutes }, { full: false, at: slot.time });
  };
  const start = () => ask(() => { dismissed.current = 0; close(); const on = view === 'mes' ? (monthOf(day) > monthOf(today) ? `${monthOf(day)}-01` : addDays(today, 1)) : days.find((d) => d > today) ?? (day > today ? day : addDays(today, 1)); open({ ...EMPTY, ...usual, day: on }, { full: false, at: null }); });
  const find = (key: string) => items.find((i) => i.key === key);
  const edit = (item: Item) => open(fromItem(item), { id: item.key, full: item.kind === 'session', at: item.time });
  const again = (item: Item) => ask(() => open({ ...fromItem(item), done: false, day: [1, 2, 3, 4, 5, 6, 7].map((n) => addDays(today, n)).find((d) => new Date(d).getUTCDay() === new Date(item.day).getUTCDay())! }, { full: true, at: item.time }));
  const look = (key: string, from: 'item' | 'row') => { if (key === draft?.id) return; ask(() => { setDraft(undefined); setPeek({ key, from }); }); };

  const latest = (item: Item) => (item.kind === 'session' ? client.getQueryData<AdminLiveSession[]>(['live'])?.find((s) => s.id === item.key) ?? item.session : client.getQueryData<Task[]>(['tasks'])?.find((t) => t.id === item.key) ?? item.task);
  /** Se ve hecho enseguida; si el servidor no pudo, vuelve a como estaba. */
  const store = async (item: Item, change: Partial<AdminLiveSession> & Partial<Task>): Promise<boolean> => {
    const [key, path] = item.kind === 'session' ? ['live', '/admin/training/live'] : ['tasks', '/admin/tasks'];
    // Se parte de lo guardado en ese momento, no de como estaba al ofrecer "Deshacer": entre una cosa y otra pudo cambiar el título
    return saveShown<{ id: string }[]>(client, key, (list) => list.map((x) => (x.id === item.key ? { ...x, ...change } : x)), (list) => {
      const { id, ...body } = list.find((x) => x.id === item.key) ?? { ...(item.kind === 'session' ? item.session : item.task), ...change };
      return api(`${path}/${id}`, { method: 'PUT', body });
    });
  };
  const asChange = (kind: Item['kind'], slot: Slot) => (kind === 'session' ? { startsAt: new Date(startOf(slot)).toISOString(), minutes: slot.minutes } : { day: slot.day, time: slot.time });
  const reslot = async (key: string, slot: Slot) => {
    if (key.startsWith('draft')) return patch({ ...slot, minutes: form.kind === 'task' ? form.minutes : slot.minutes });
    const item = find(key);
    if (!item) return;
    setPeek(undefined);
    const stretched = slot.day === item.day && slot.time === item.time;
    if (await store(item, asChange(item.kind, slot))) say(stretched ? `Ahora dura ${lengthName(slot.minutes)}` : `Pasó a ${slot.day === item.day ? '' : `${/^(Hoy|Mañana)/.test(dayName(slot.day, today)) ? dayName(slot.day, today).toLowerCase() : `${longDate(startOf(slot)).toLowerCase()}`}, `}${slotName(slot, 'task').toLowerCase()}`, { action: { label: 'Deshacer', onClick: () => void store(item, asChange(item.kind, item)) } });
  };
  const toggle = async (item: Item) => {
    if (item.kind !== 'task') return;
    const done = !item.task.done;
    if (await store(item, { done }) && done) say('Pendiente hecho', { action: { label: 'Deshacer', onClick: () => void store(item, { done: false }) } });
  };
  const note = async (title: string) => { try { await api('/admin/tasks', { method: 'POST', body: { title, day: today } }); await client.invalidateQueries({ queryKey: ['tasks'] }); return true; } catch (cause) { toast.error((cause as Error).message); return false; } };

  /** Con `all`, el cambio también va para las que siguen en la serie. */
  const send = async (sent: Form, following: boolean, then?: () => void) => {
    const task = sent.kind === 'task', id = draft?.id, { title, description, host, minutes, weeks, day: on, time, done } = sent;
    setSaving(true);
    try {
      await api(`${task ? '/admin/tasks' : '/admin/training/live'}${id ? `/${id}` : ''}`, { method: id ? 'PUT' : 'POST', body: task ? { title, day: on, time, done } : { title, description, host, minutes, joinUrl: sent.joinUrl.trim() || null, startsAt: startOf(sent), ...(id ? { following } : { weeks }) } });
      await client.invalidateQueries({ queryKey: [task ? 'tasks' : 'live'] });
      say(task ? id ? 'Pendiente guardado' : 'Pendiente anotado' : id ? following ? 'Guardada esta y las que siguen' : 'Sesión guardada' : weeks > 1 ? `${weeks} sesiones programadas` : 'Sesión programada', { description: task || sent.joinUrl.trim() ? undefined : 'Acuérdate de ponerle el enlace antes de ese día.' });
      close(); then?.();
    } catch (cause) { toast.error((cause as Error).message); } finally { setSaving(false); }
  };
  const linkError = 'Pega el enlace completo, que empiece por https://';
  const submit = (then?: () => void) => {
    if (saving || !draft) return;
    const found: Errors = {};
    if (form.kind === 'session') { const result = LiveSessionInput.safeParse({ ...form, joinUrl: form.joinUrl.trim() || null, startsAt: startOf(form) }); if (!result.success) for (const issue of result.error.issues) found[String(issue.path[0])] ??= issue.path[0] === 'joinUrl' ? linkError : issue.message; }
    if (!form.title.trim()) found.title = form.kind === 'task' ? 'Escribe qué hay que hacer' : 'Escribe el título';
    setErrors(found);
    if (Object.keys(found).length) { toast.error(Object.values(found)[0]!); requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()); return; }
    const rest = later(sessions.find((s) => s.id === draft.id), sessions).length;
    if (rest && dirty) setScope({ title: '¿Para cuáles es el cambio?', act: 'Cambiar', count: rest, run: (all) => void send(form, all, then) }); else void send(form, false, then);
  };
  const remove = (item: Item) => {
    const run = async (following: boolean) => {
      const task = item.kind === 'task';
      setSaving(true);
      try {
        await api(`${task ? '/admin/tasks' : '/admin/training/live'}/${item.key}${following ? '?following=true' : ''}`, { method: 'DELETE' });
        close(); void client.invalidateQueries({ queryKey: [task ? 'tasks' : 'live'] });
        say(task ? 'Pendiente eliminado' : following ? 'Sesiones eliminadas' : 'Sesión eliminada', task ? { action: { label: 'Deshacer', onClick: () => void api('/admin/tasks', { method: 'POST', body: item.task }).then(() => client.invalidateQueries({ queryKey: ['tasks'] }), (cause: Error) => toast.error(cause.message)) } } : undefined);
      } catch (cause) { toast.error((cause as Error).message); } finally { setSaving(false); }
    };
    if (item.kind === 'task') void run(false); else setScope({ title: `¿Eliminar ${item.title}?`, act: 'Eliminar', danger: true, count: later(item.session, sessions).length, run: (all) => void run(all) });
  };
  const putLink = async (item: Item, url: string) => {
    if (!LiveSessionInput.shape.joinUrl.safeParse(url).success) { toast.error(linkError); return false; }
    const ok = await store(item, { joinUrl: url });
    if (ok) say('Enlace guardado', item.kind === 'session' && later(item.session, sessions).some((s) => !s.joinUrl) ? { action: { label: 'Usarlo en las que siguen', onClick: () => void inTurn('live', () => api(`/admin/training/live/${item.key}`, { method: 'PUT', body: { ...latest(item), joinUrl: url, following: true } })).then(() => client.invalidateQueries({ queryKey: ['live'] }), (cause: Error) => toast.error(cause.message)) } } : undefined);
    return ok;
  };
  const outside = (target: Element) => { if (target.closest('[data-item], [data-row]')) return; dismissed.current = performance.now(); setPeek(undefined); };

  useSubmitKey(() => { if (draft && (dirty || !draft.id) && !leaving && !scope) submit(); });
  const keys = useRef<(e: KeyboardEvent) => void>(undefined);
  useEffect(() => { keys.current = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || draft || document.querySelector('dialog[open]') || (e.target as Element).closest?.('input, textarea, [role=listbox], [role=combobox]')) return;
    const key = e.key.toLowerCase(), by = key === 'j' ? 1 : key === 'k' ? -1 : 0;
    if (KEYS[key]) go({ vista: KEYS[key] }); else if (key === 't') go({ dia: today }); else if (key === 'c') start(); else if (by) go({ dia: stepDay(view, day, by, narrow) }); else return;
    e.preventDefault(); if (key !== 'c') setPeek(undefined);
  }; });
  useEffect(() => { const on = (e: KeyboardEvent) => keys.current?.(e); document.addEventListener('keydown', on); return () => document.removeEventListener('keydown', on); }, []);

  const failed = live.error && !live.data ? live : notes.error && !notes.data ? notes : undefined;
  if (failed) return <Failed error={failed.error!} retry={() => void failed.refetch()} />;
  const loading = !live.data || !notes.data, next = upcoming(sessions, now).map(sessionItem), soon = next.find((i) => i.kind === 'session' && !i.session.joinUrl && new Date(i.session.startsAt).getTime() - now < URGENT);
  const todo = items.filter((i) => i.kind === 'task' && !i.task.done).sort((a, b) => a.day.localeCompare(b.day) || byTime(a, b));
  const at = peek && find(peek.key), begins = draft ? new Date(startOf(form)).getTime() : 0, clash = draft && form.kind === 'session' ? sessions.find((s) => s.id !== draft.id && new Date(s.startsAt).getTime() < begins + form.minutes * 60_000 && begins < new Date(s.startsAt).getTime() + s.minutes * 60_000)?.title : undefined;
  const drafts: Shown[] = draft ? Array.from({ length: form.kind === 'session' ? form.weeks : 1 }, (_, i) => ({ key: i ? `draft-${i}` : 'draft', kind: form.kind, title: form.title.trim() || (form.kind === 'task' ? 'Nuevo pendiente' : draft.id ? 'Sin título' : 'Nueva sesión'), day: addDays(form.day, i * 7), time: form.time, minutes: form.kind === 'task' ? 30 : form.minutes })) : [];
  const shown: Shown[] = [...items.filter((i) => i.key !== draft?.id).map((i) => ({ key: i.key, kind: i.kind, title: i.title, day: i.day, time: i.time, minutes: i.minutes, item: i })), ...drafts], busy = new Set(next.map((i) => i.day));
  const props = { days, today, now, shown, loading, narrow, onOpen: (key: string) => look(key, 'item'), onToggle: (item: Item) => void toggle(item), onDay: (d: string) => go({ vista: 'dia', dia: d }), onSlot: create, onReslot: (key: string, slot: Slot) => void reslot(key, slot) };
  const link = lastLink(sessions, draft?.id ?? peek?.key), current = draft?.id ? sessions.find((s) => s.id === draft.id) : undefined, isToday = days.includes(today) && (view !== 'mes' || monthOf(day) === monthOf(today));
  const kind = (value: Form['kind']) => patch({ kind: value, time: value === 'task' ? draft!.at : form.time ?? usual.time, weeks: 1 });

  return (
    <div className="flex flex-col xl:h-[calc(100dvh-5.4rem)] xl:min-h-[36rem]">
      <header className="flex flex-wrap items-center gap-x-1 gap-y-3 pb-4">
        <h1 aria-live="polite" className="mr-auto min-w-0 text-xl tracking-[-0.015em]"><span className="sr-only">Sesiones en línea: </span>{rangeTitle(view, days, day)}</h1>
        <div className="flex items-center max-sm:order-1">
          <Button size="sm" variant="ghost" disabled={isToday} title="Ir a hoy (T)" onClick={() => go({ dia: today })}>Hoy</Button>
          <Button variant="ghost" size="icon" aria-label={`Atrás: ${NAMES[view].toLowerCase()} anterior`} title="Atrás (K)" onClick={() => go({ dia: stepDay(view, day, -1, narrow) })}><IconChevronLeft size={18} /></Button>
          <Button variant="ghost" size="icon" aria-label={`Adelante: ${NAMES[view].toLowerCase()} siguiente`} title="Adelante (J)" onClick={() => go({ dia: stepDay(view, day, 1, narrow) })}><IconChevronRight size={18} /></Button>
        </div>
        <Segments label="Ver por" className="mx-2 max-sm:order-1 max-sm:mr-0 max-sm:ml-auto" value={view} onChange={(vista) => { setPeek(undefined); go({ vista }); }} options={VIEWS.map((v) => ({ value: v, label: NAMES[v], title: `${NAMES[v]} (${NAMES[v][0]})` }))} />
        <Button variant="primary" title="Crear (C)" onClick={start}><IconPlus size={16} aria-hidden />Crear</Button>
      </header>
      {soon && !draft ? <p className="-mt-1 pb-3 text-warn"><span className="font-medium">{soon.kind === 'session' ? countdown(soon.session, now) : ''} es “{soon.title}” y todavía no tiene enlace para entrar.</span> <button type="button" data-row={`aviso-${soon.key}`} onClick={() => edit(soon)} className="font-semibold underline underline-offset-3">Ponerlo</button></p> : null}
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-x-7 gap-y-9 xl:grid-cols-[minmax(0,1fr)_18.5rem]">
        <div className="flex min-h-0 min-w-0 flex-col md:max-xl:h-[calc(100dvh-10rem)] md:max-xl:min-h-[34rem]">{view === 'mes' ? <MonthView {...props} month={monthOf(day)} /> : <HoursView key={view} {...props} />}</div>
        {draft?.full && form.kind === 'session' ? (
          <div key="ficha" className="z-30 overflow-y-auto overscroll-contain bg-wash [scrollbar-width:thin] max-xl:fixed max-xl:inset-y-0 max-xl:right-0 max-xl:w-full max-xl:border-l max-xl:border-line max-xl:shadow-float sm:max-xl:w-[25rem] xl:rounded-xl">
            <Sheet key={draft.id ?? 'nueva'} draft={draft} form={form} errors={errors} sessions={sessions} now={now} today={today} usual={link} clash={clash} following={later(current, sessions).length} dirty={dirty} saving={saving} patch={patch} onClose={() => ask(close)} onSave={() => submit()} onDelete={() => { const item = find(draft.id!); if (item) remove(item); }} onAgain={() => { const item = find(draft.id!); if (item) again(item); }} />
          </div>
        ) : (
          <div key="listas" className={cx('flex flex-col gap-7 overflow-y-auto [scrollbar-width:none] sm:max-xl:grid sm:max-xl:grid-cols-2 sm:max-xl:gap-x-9 xl:pb-2', loading && 'invisible')}>
            {view === 'mes' ? null : <div className="max-xl:hidden"><MiniMonth value={day} today={today} range={view === 'semana' ? days : undefined} busy={busy} onPick={(d) => go({ dia: d })} /></div>}
            <Side tasks={todo} next={next} now={now} today={today} onOpen={(key) => look(key, 'row')} onToggle={(item) => void toggle(item)} onNote={note} />
          </div>
        )}
      </div>
      {draft && !(draft.full && form.kind === 'session') ? <QuickCard key={draft.id ?? 'nueva'} draft={draft} form={form} errors={errors} today={today} usual={link} clash={clash} saving={saving} patch={patch} onKind={kind} onMore={() => setDraft({ ...draft, full: true })} onSave={() => submit()} onClose={() => ask(close)} onOutside={(target) => { if (dirty || saving || target.closest('[data-item="draft"], [aria-label="Calendario"], header')) return; close(); }} /> : null}
      {at && !draft ? <PeekCard key={at.key} item={at} from={peek.from} now={now} today={today} usual={link} following={at.kind === 'session' ? later(at.session, sessions).length : 0} onLink={(url) => putLink(at, url)} onToggle={() => { void toggle(at); setPeek(undefined); }} onEdit={() => edit(at)} onAgain={() => again(at)} onDelete={() => remove(at)} onOutside={outside} onClose={() => { document.querySelector<HTMLElement>(`[data-${peek.from}="${at.key}"] button:not([role=checkbox])`)?.focus(); setPeek(undefined); }} /> : null}
      <LeaveDialog to={leaving ? 'salir' : undefined} name={form.title.trim() || (form.kind === 'task' ? 'El pendiente' : 'La sesión')} onStay={() => setLeaving(undefined)} onDiscard={() => { const then = leaving; setLeaving(undefined); close(); then?.(); }} onSave={() => { const then = leaving; setLeaving(undefined); submit(then); }} />
      <Dialog open={Boolean(scope)} title={scope?.title ?? ''} onClose={() => setScope(undefined)} actions={scope ? <>
        <Button variant="ghost" className="mr-auto -ml-3" onClick={() => setScope(undefined)}>Cancelar</Button>
        <Button variant={scope.danger && !scope.count ? 'danger' : 'secondary'} onClick={() => { setScope(undefined); scope.run(false); }}>{scope.count ? 'Solo esta' : scope.act}</Button>
        {scope.count ? <Button variant={scope.danger ? 'danger' : 'primary'} onClick={() => { setScope(undefined); scope.run(true); }}>Esta y {scope.count === 1 ? 'la que sigue' : `las ${scope.count} que siguen`}</Button> : null}
      </> : null}>{scope?.danger ? 'Sale del calendario de la página enseguida. A quien ya la agregó al suyo no le avisa: escríbeles si la cancelas.' : 'Se programaron juntas, una por semana. Si cambiaste el día o la hora, las que siguen se corren lo mismo.'}</Dialog>
    </div>
  );
}
