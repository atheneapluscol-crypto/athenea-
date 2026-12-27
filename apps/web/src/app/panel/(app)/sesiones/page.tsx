'use client';
import type { LiveSession } from '@athenea/contracts';
import { IconPlus } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, Button, Confirm, Empty, Failed, Field, Frame, Input, PageHeader, Select, SkeletonRows, Textarea } from '@/components/ui';
import { api } from '@/lib/api';
import { useSave } from '@/lib/hooks';
import { countdown, fromField, isLive, longDate, timeRange, toField, upcoming } from '@/lib/live';

const LENGTHS = [30, 45, 60, 90, 120, 180];

export default function LiveSessions() {
  const { data, error, isPending, refetch } = useQuery({ queryKey: ['live'], queryFn: () => api<LiveSession[]>('/admin/training/live'), refetchInterval: 60_000 });
  const [open, setOpen] = useState<string>();
  const now = Date.now(), next = upcoming(data ?? [], now), past = (data ?? []).filter((s) => !next.includes(s));
  const close = () => setOpen(undefined);
  const row = (s: LiveSession) => (
    <li key={s.id}>{open === s.id ? <Editor session={s} close={close} /> : (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <span className="min-w-52 flex-1"><span className="block font-medium text-ink">{s.title}</span><span className="tnum block text-xs text-muted">{longDate(s.startsAt)}, {timeRange(s)}{s.host ? `, con ${s.host}` : ''}</span></span>
        {next.includes(s) ? <>{s.joinUrl ? null : <Badge tone="warn">Falta el enlace</Badge>}<Badge tone={isLive(s, now) ? 'ok' : 'info'}>{countdown(s, now)}</Badge></> : <Badge tone="idle">Terminó</Badge>}
        <Button size="sm" aria-label={`Editar ${s.title}`} onClick={() => setOpen(s.id)}>Editar</Button>
      </div>)}</li>
  );
  return (
    <>
      <PageHeader title="Sesiones en línea" description="Capacitaciones en vivo, por videollamada. Salen en el calendario de Capacitaciones y la próxima, en la portada."><Button variant="primary" onClick={() => setOpen('new')}><IconPlus size={16} />Programar sesión</Button></PageHeader>
      <Frame>
        {open === 'new' ? <div className={data?.length ? 'border-b border-line' : undefined}><Editor close={close} /></div> : null}
        {error ? <Failed error={error} retry={() => void refetch()} /> : isPending ? <SkeletonRows rows={4} /> : next.length ? <ul className="divide-y divide-line">{next.map(row)}</ul>
          : open === 'new' ? null : <Empty title="No hay sesiones programadas" action={<Button variant="primary" onClick={() => setOpen('new')}>Programar sesión</Button>}>Mientras no haya ninguna, el calendario no se muestra en la página.</Empty>}
      </Frame>
      {past.length ? <section className="mt-8"><h2 className="mb-3 text-base">Las que ya pasaron</h2><Frame><ul className="divide-y divide-line">{past.map(row)}</ul></Frame></section> : null}
    </>
  );
}

function Editor({ session, close }: { session?: LiveSession; close: () => void }) {
  const [form, setForm] = useState({ title: session?.title ?? '', at: session ? toField(session.startsAt) : '', minutes: session?.minutes ?? 60, joinUrl: session?.joinUrl ?? '', host: session?.host ?? '', description: session?.description ?? '', weeks: 1 });
  const [removing, setRemoving] = useState(false);
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));
  const { at, weeks, ...rest } = form;
  const save = useSave(() => api(`/admin/training/live${session ? `/${session.id}` : ''}`, { method: session ? 'PUT' : 'POST', body: { ...rest, joinUrl: form.joinUrl.trim() || null, startsAt: fromField(at), ...(session ? {} : { weeks }) } }), { done: session ? 'Sesión guardada' : weeks > 1 ? `${weeks} sesiones programadas` : 'Sesión programada', refresh: ['live'], onSuccess: close });
  const remove = useSave(() => api(`/admin/training/live/${session?.id}`, { method: 'DELETE' }), { done: 'Sesión eliminada', refresh: ['live'], onSuccess: close });
  return (
    <form className="space-y-4 bg-wash p-4 sm:p-5" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined); }}>
      <Field label="Título">{(p) => <Input {...p} required autoFocus maxLength={160} placeholder="Cómo vender planes de hogar" value={form.title} onChange={(e) => set({ title: e.target.value })} />}</Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Fecha y hora" hint="Hora de Colombia">{(p) => <Input {...p} required type="datetime-local" value={at} onChange={(e) => set({ at: e.target.value })} />}</Field>
        <Field label="Duración">{(p) => <Select {...p} value={form.minutes} onChange={(e) => set({ minutes: Number(e.target.value) })}>{[...new Set([...LENGTHS, form.minutes])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m < 60 ? `${m} minutos` : `${String(m / 60).replace('.', ',')} ${m === 60 ? 'hora' : 'horas'}`}</option>)}</Select>}</Field>
        {session ? null : <Field label="Repetir">{(p) => <Select {...p} value={weeks} onChange={(e) => set({ weeks: Number(e.target.value) })}>{[1, 2, 3, 4, 6, 8, 12].map((n) => <option key={n} value={n}>{n === 1 ? 'Una sola vez' : `Cada semana, ${n} veces`}</option>)}</Select>}</Field>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Enlace de la videollamada" hint="Google Meet, Zoom o YouTube. Puedes agregarlo después.">{(p) => <Input {...p} type="url" maxLength={2000} placeholder="https://meet.google.com/" value={form.joinUrl} onChange={(e) => set({ joinUrl: e.target.value })} />}</Field>
        <Field label="Quién la dicta (opcional)">{(p) => <Input {...p} maxLength={120} value={form.host} onChange={(e) => set({ host: e.target.value })} />}</Field>
      </div>
      <Field label="De qué se trata (opcional)">{(p) => <Textarea {...p} rows={3} maxLength={2000} value={form.description} onChange={(e) => set({ description: e.target.value })} />}</Field>
      <div className="flex flex-wrap gap-2">
        {session ? <Button variant="danger" onClick={() => setRemoving(true)}>Eliminar</Button> : null}
        <span className="ml-auto flex gap-2"><Button variant="ghost" onClick={close}>Cancelar</Button><Button type="submit" variant="primary" loading={save.isPending}>{session ? 'Guardar sesión' : 'Programar'}</Button></span>
      </div>
      <Confirm open={removing} title={`¿Eliminar ${session?.title ?? ''}?`} action="Eliminar" loading={remove.isPending} onClose={() => setRemoving(false)} onConfirm={() => remove.mutate(undefined)}>Sale del calendario enseguida. A quien ya la agregó al suyo no le avisa: escríbeles si la cancelas.</Confirm>
    </form>
  );
}
