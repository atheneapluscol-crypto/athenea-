'use client';
import type { AdminLiveSession } from '@athenea/contracts';
import { IconCopy, IconTrash, IconX } from '@tabler/icons-react';
import { plain } from '@/lib/copy';
import { noon, startOf } from '@/lib/agenda';
import { addDays, countdown, dateParts, longDate, platform, timeRange, upcoming } from '@/lib/live';
import { Picker } from '../picker';
import { DayLeaf } from '../site/pieces';
import { Button, Field, Input, Textarea } from '../ui';
import { LengthField, LinkField, TimeField } from './fields';
import type { Draft, Errors, Form, Patch } from './form';
import { DayField } from './parts';

const REPEATS = [1, 2, 3, 4, 6, 8, 12];
/** Todo lo de una sesión. */
export function Sheet({ draft, form, errors, sessions, now, today, usual, clash, following, dirty, saving, patch, onClose, onSave, onDelete, onAgain }: {
  draft: Draft; form: Form; errors: Errors; sessions: AdminLiveSession[]; now: number; today: string; usual?: string; clash?: string; following: number; dirty: boolean; saving: boolean; patch: Patch; onClose: () => void; onSave: () => void; onDelete: () => void; onAgain: () => void;
}) {
  const saved = Boolean(draft.id), startsAt = startOf(form), slot = { startsAt, minutes: form.minutes }, over = !upcoming([slot], now).length, where = platform(form.joinUrl), hosts = [...new Set(sessions.flatMap((s) => s.host ?? []))];
  return (
    <section aria-label={saved ? 'Sesión' : 'Nueva sesión'} className="flex min-h-full flex-col px-5 pt-3 xl:px-4">
      <div className="mb-3 flex min-h-9 items-center">
        <h2 className="mr-auto text-base">{saved ? over && !dirty ? 'Ya terminó' : 'Sesión en línea' : 'Nueva sesión'}</h2>
        {saved ? <><Button variant="ghost" size="icon" aria-label="Programar otra igual" title="Programar otra igual" onClick={onAgain}><IconCopy size={16} /></Button><Button variant="ghost" size="icon" aria-label="Eliminar la sesión" title="Eliminar" onClick={onDelete}><IconTrash size={16} /></Button></> : null}
        <Button variant="ghost" size="icon" aria-label="Cerrar" title="Cerrar" className="-mr-2" onClick={onClose}><IconX size={18} /></Button>
      </div>
      <form noValidate className="flex flex-1 flex-col gap-4" onSubmit={(e) => { e.preventDefault(); onSave(); }}>
        <Field label="Título" error={errors.title}>{(p) => <Textarea {...p} autoFocus={!saved} rows={1} maxLength={160} placeholder="Cómo vender planes de hogar" value={form.title} onChange={(e) => patch({ title: e.target.value.replace(/\n/g, ' ') })} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} className="field-sizing-content min-h-0! resize-none! py-2! text-lg! leading-snug font-semibold" />}</Field>
        <div className="space-y-2">
          <p className="font-medium text-ink">Cuándo</p>
          <DayField value={form.day} today={today} onChange={(day) => patch({ day })} />
          <div className="grid grid-cols-2 gap-2"><TimeField form={form} patch={patch} /><LengthField form={form} patch={patch} /></div>
          {saved ? null : <Picker label="Repetir" value={String(form.weeks)} options={REPEATS.map((n) => ({ value: String(n), label: n === 1 ? 'Solo esta vez' : `Cada semana, ${n} veces` }))} onChange={(n) => patch({ weeks: Number(n) })} />}
          {form.weeks > 1 ? <p className="text-xs text-muted">La última, el {longDate(noon(addDays(form.day, (form.weeks - 1) * 7))).toLowerCase()}.</p> : following ? <p className="text-xs text-muted">{following === 1 ? 'Le sigue una más de la misma serie.' : `Le siguen ${following} más de la misma serie.`} Al guardar eliges si el cambio es para todas.</p> : null}
          {clash ? <p className="text-xs font-medium text-warn">A esa hora ya está “{clash}”.</p> : null}
        </div>
        <Field label="Enlace para entrar" error={errors.joinUrl} hint={form.joinUrl.trim() ? where ? 'Aparece en la página 15 minutos antes.' : undefined : 'Puedes ponerlo después.'}>{(p) => <LinkField {...p} value={form.joinUrl} usual={usual} onChange={(joinUrl) => patch({ joinUrl })} />}</Field>
        <Field label="Quién la dicta">{(p) => (hosts.length ? <Picker id={p.id} label="Quién la dicta" custom value={form.host} placeholder="Sin nombre" options={[{ value: '', label: 'Sin nombre' }, ...hosts.map((h) => ({ value: h, label: h }))]} onChange={(host) => patch({ host })} /> : <Input {...p} maxLength={120} value={form.host} onChange={(e) => patch({ host: e.target.value })} className="bg-sheet" />)}</Field>
        <Field label="De qué se trata" error={errors.description}>{(p) => <Textarea {...p} rows={2} maxLength={2000} value={form.description} onChange={(e) => patch({ description: e.target.value })} className="field-sizing-content max-h-52 min-h-16! bg-sheet" />}</Field>
        {over ? null : <figure>
          <figcaption className="mb-1.5 font-medium text-ink">Así se ve en la portada</figcaption>
          <div className="grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-3 rounded-2xl bg-night p-3"><DayLeaf {...dateParts(startsAt)} /><div className="min-w-0"><p className="flex items-center gap-1.5 text-xs font-medium text-cyan"><span aria-hidden className="size-1.5 rounded-full bg-current" />{countdown(slot, now)}</p><p className="mt-1 line-clamp-3 text-base leading-tight font-medium text-white [overflow-wrap:anywhere]">{plain(form.title) || 'El título de la sesión'}</p><p className="tnum mt-1 text-xs text-mist">{timeRange(slot)}</p></div></div>
        </figure>}
        <div className="sticky bottom-0 -mx-5 mt-auto flex items-center gap-2 border-t border-line bg-wash px-5 py-3 xl:-mx-4 xl:px-4">
          <p role="status" className="mr-auto text-xs text-muted">{saved ? dirty ? 'Cambios sin guardar' : 'Todo guardado' : null}</p>
          <Button type="submit" variant="primary" loading={saving} disabled={saved && !dirty} title="Ctrl + Enter">{saved ? 'Guardar cambios' : form.weeks > 1 ? `Programar las ${form.weeks}` : 'Programar'}</Button>
        </div>
      </form>
    </section>
  );
}
