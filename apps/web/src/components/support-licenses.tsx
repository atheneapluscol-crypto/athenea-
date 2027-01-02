'use client';
import { LICENSE_STATUSES, type LicenseStatus, type SupportLicense } from '@athenea/contracts';
import { IconPlus } from '@tabler/icons-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { useSave } from '@/lib/hooks';
import { addDays, dayKey } from '@/lib/live';
import { LICENSE_STATUS_META, licenseLeft } from '@/lib/support';
import { DayField } from './agenda/parts';
import { Picker } from './picker';
import { Button, Empty, Field, Input, cx } from './ui';

const STATUSES = LICENSE_STATUSES.map((value) => ({ value, label: LICENSE_STATUS_META[value].label }));
const FRESH = ['support'], USUAL_DAYS = 30;

/** Hasta cuándo sirve. Sin fecha, no vence. */
const Until = ({ value, today, onChange }: { value: string | null; today: string; onChange: (day: string | null) => void }) => (
  <div className="min-w-0">
    <div className="mb-1.5 flex items-baseline justify-between gap-2"><span className="font-medium text-ink">Vence</span>{value ? <button type="button" onClick={() => onChange(null)} className="font-medium text-brand hover:underline">Quitar fecha</button> : null}</div>
    {value ? <DayField value={value} today={today} onChange={onChange} /> : <Button onClick={() => onChange(addDays(today, USUAL_DAYS))} className="w-full justify-between">No vence<span className="text-brand">Poner fecha</span></Button>}
  </div>
);

function LicenseEditor({ license, today }: { license: SupportLicense; today: string }) {
  const [status, setStatus] = useState<LicenseStatus>(license.status), [expiresOn, setExpiresOn] = useState(license.expiresOn);
  // Otra persona del equipo pudo cambiarla mientras tanto
  useEffect(() => { setStatus(license.status); setExpiresOn(license.expiresOn); }, [license.status, license.expiresOn]);
  const save = useSave((body: { status: LicenseStatus; expiresOn: string | null }) => api(`/admin/support/licenses/${license.id}`, { method: 'PATCH', body }), { done: 'Licencia actualizada', refresh: FRESH });
  const dirty = status !== license.status || expiresOn !== license.expiresOn, past = status === 'ACTIVE' && expiresOn !== null && expiresOn < today;
  const { text, soon } = licenseLeft(license, today), { label, tone } = LICENSE_STATUS_META[license.status];
  return (
    <li className="py-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><p className="font-medium text-ink">{license.name}</p><p className="text-muted">{[license.plan, license.orderCode].filter(Boolean).join(' · ')}</p></div>
        <div className="shrink-0 text-right"><span className={`inline-flex rounded-full px-2.5 py-0.5 text-sm font-medium ${tone}`}>{label}</span>{license.status === 'ACTIVE' ? <p className={cx('tnum mt-1', soon ? 'text-warn' : 'text-muted')}>{text}</p> : null}</div>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); if (dirty && !past) save.mutate({ status, expiresOn }); }} className="mt-4 grid items-end gap-3 sm:grid-cols-[11rem_minmax(0,1fr)_auto]">
        <Field label="Estado">{(props) => <Picker {...props} label="Estado" value={status} options={STATUSES} onChange={(v) => setStatus(v as LicenseStatus)} />}</Field>
        <Until value={expiresOn} today={today} onChange={setExpiresOn} />
        <Button type="submit" variant="primary" disabled={!dirty || past} loading={save.isPending}>Guardar</Button>
      </form>
      {past ? <p role="status" className="mt-2 text-warn">Para dejarla activa, elige una fecha que no haya pasado.</p> : null}
    </li>
  );
}

function NewLicense({ id, today, onClose }: { id: string; today: string; onClose: () => void }) {
  const [name, setName] = useState(''), [plan, setPlan] = useState(''), [expiresOn, setExpiresOn] = useState<string | null>(addDays(today, USUAL_DAYS));
  const add = useSave(() => api(`/admin/support/${id}/licenses`, { method: 'POST', body: { name: name.trim(), plan: plan.trim(), expiresOn } }), { done: 'Licencia agregada', refresh: FRESH, onSuccess: onClose });
  const submit = (e: FormEvent) => { e.preventDefault(); if (name.trim()) add.mutate(undefined); };
  return (
    <form onSubmit={submit} className="grid items-end gap-3 border-t border-line py-5 sm:grid-cols-2">
      <Field label="Qué licencia es">{(props) => <Input {...props} autoFocus value={name} maxLength={200} placeholder="Game Pass Ultimate" onChange={(e) => setName(e.target.value)} />}</Field>
      <Field label="Plan o perfil">{(props) => <Input {...props} value={plan} maxLength={120} placeholder="Opcional" onChange={(e) => setPlan(e.target.value)} />}</Field>
      <Until value={expiresOn} today={today} onChange={setExpiresOn} />
      <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button type="submit" variant="primary" disabled={!name.trim()} loading={add.isPending}>Agregar</Button></div>
    </form>
  );
}

/** Todas las de esa persona: las activas son las que ella ve en su chat. */
export function Licenses({ id, licenses, canAdd }: { id: string; licenses: SupportLicense[]; canAdd: boolean }) {
  const [adding, setAdding] = useState(false), today = dayKey(Date.now());
  return (
    <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
      <div className="mx-auto max-w-2xl px-5 py-3">
        {licenses.length ? <ul className="divide-y divide-line">{licenses.map((license) => <LicenseEditor key={license.id} license={license} today={today} />)}</ul> : adding ? null : <Empty title="Sin licencias">Aparecen solas al entregar un pedido de una cuenta o un plan por días.</Empty>}
        {canAdd ? adding ? <NewLicense id={id} today={today} onClose={() => setAdding(false)} /> : <div className={cx('py-5', licenses.length ? 'border-t border-line' : 'text-center')}><Button onClick={() => setAdding(true)}><IconPlus size={16} aria-hidden />Agregar licencia</Button></div> : null}
      </div>
    </div>
  );
}
