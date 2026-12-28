'use client';
import type { Person } from '@athenea/contracts';
import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { History } from '@/components/history';
import { NewCode } from '@/components/new-code';
import { Face, first } from '@/components/together';
import { Button, Confirm, Failed, Field, Frame, Input, PageHeader, SkeletonRows } from '@/components/ui';
import { api } from '@/lib/api';
import { useSave, useUrlState } from '@/lib/hooks';
import { useMe } from '@/lib/taste';
import { useOthers } from '@/lib/together';

const ROLE = { OWNER: 'Dueño', DEVELOPER: 'Desarrollador', MEMBER: '' };
const SINCE = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' });
type Fresh = { person: Person; code: string };

export default function People() {
  const me = useMe().data, others = useOthers();
  const [params, set] = useUrlState(), person = params.get('persona') ?? '';
  const { data, error, refetch } = useQuery({ queryKey: ['people'], queryFn: () => api<Person[]>('/admin/people') });
  const [name, setName] = useState(''), [fresh, setFresh] = useState<Fresh>(), [again, setAgain] = useState<Person>(), [leaving, setLeaving] = useState<Person>();
  const show = (made: Fresh) => { setFresh(made); setName(''); setAgain(undefined); };
  const add = useSave(() => api<Fresh>('/admin/people', { method: 'POST', body: { name } }), { refresh: ['people'], onSuccess: show });
  const renew = useSave((p: Person) => api<Fresh>(`/admin/people/${p.id}/code`, { method: 'POST' }), { refresh: ['people'], onSuccess: show });
  const remove = useSave((p: Person) => api(`/admin/people/${p.id}`, { method: 'DELETE' }), { refresh: ['people'], done: 'Ya no puede entrar', onSuccess: (_, p) => { setLeaving(undefined); if (fresh?.person.id === p.id) setFresh(undefined); } });
  const submit = (e: FormEvent) => { e.preventDefault(); if (name.trim() && !add.isPending) add.mutate(undefined); };
  if (me?.role === 'MEMBER') return <PageHeader title="Personas" description="Solo el dueño puede agregar o quitar personas." />;
  return (
    <>
      <PageHeader title="Personas" description="Quiénes entran al panel y qué ha cambiado cada una. Todas pueden trabajar en todo, con su propio código." />
      <div className="grid gap-x-12 gap-y-9 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-label="Agregar a alguien" className="lg:order-last">
          {fresh ? <><h2 className="mb-2 text-base">El código de {fresh.person.name}</h2><NewCode code={fresh.code} onDone={() => setFresh(undefined)}>Envíaselo ahora, porque no se vuelve a mostrar. Con él entra en {location.host}/panel.</NewCode></> : (
            <form method="post" noValidate onSubmit={submit} className="flex flex-col gap-4">
              <h2 className="text-base">Agregar a alguien</h2>
              <Field label="Nombre" hint="Es el que verán los demás junto a su cursor.">{(p) => <Input {...p} name="name" autoComplete="off" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
              <p><Button type="submit" variant={name.trim() ? 'primary' : 'secondary'} disabled={!name.trim()} loading={add.isPending}>Crear su código</Button></p>
            </form>
          )}
        </section>
        <div className="min-w-0 space-y-9">
          <Frame>
            {error ? <Failed error={error} retry={() => void refetch()} /> : !data ? <SkeletonRows rows={3} /> : (
              <ul className="divide-y divide-line">
                {data.map((p) => {
                  const mine = p.id === me?.id, on = mine || others.some((o) => o.id === p.id && !o.away);
                  return (
                    <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                      <Face peer={p} className="size-10 text-sm" />
                      <span className="min-w-0 flex-1 basis-40">
                        <span className="flex items-center gap-2"><span className="truncate font-medium text-ink">{p.name}</span>{mine ? <span className="text-muted">Tú</span> : null}</span>
                        <span className="block text-xs text-muted">{ROLE[p.role] ? `${ROLE[p.role]}, ` : ''}{on ? <span className="font-medium text-ok">en el panel ahora</span> : `desde el ${SINCE.format(new Date(p.since))}`}</span>
                      </span>
                      {p.codeStart ? <span className="tnum text-xs tracking-wide text-muted max-sm:hidden" title="Así empieza su código">{p.codeStart}…</span> : null}
                      <span className="flex gap-1"><Button size="sm" variant="ghost" aria-label={`Ver los cambios de ${p.name}`} onClick={() => { set({ persona: p.id }); document.getElementById('cambios')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }}>Cambios</Button>{p.role === 'MEMBER' ? <><Button size="sm" onClick={() => setAgain(p)}>Código nuevo</Button><Button size="sm" variant="danger" onClick={() => setLeaving(p)}>Quitar</Button></> : null}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Frame>
          {data ? <History people={data} person={person} onPerson={(persona) => set({ persona })} /> : null}
        </div>
      </div>
      <Confirm open={!!again} title={`¿Otro código para ${again ? first(again.name) : ''}?`} action="Crear otro" loading={renew.isPending} onClose={() => setAgain(undefined)} onConfirm={() => { if (again) renew.mutate(again); }}>El que tiene deja de servir y su sesión se cierra en todos sus equipos.</Confirm>
      <Confirm open={!!leaving} title={`¿Quitar a ${leaving?.name ?? ''}?`} action="Quitar" loading={remove.isPending} onClose={() => setLeaving(undefined)} onConfirm={() => { if (leaving) remove.mutate(leaving); }}>Sale del panel enseguida y su código deja de servir. Lo que hizo se conserva.</Confirm>
    </>
  );
}
