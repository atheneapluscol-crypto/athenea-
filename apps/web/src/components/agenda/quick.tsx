'use client';
import { IconX } from '@tabler/icons-react';
import { useEffect, useRef } from 'react';
import { Button, cx } from '../ui';
import { LengthField, LinkField, TimeField } from './fields';
import { Float } from './float';
import type { Draft, Errors, Form, Patch } from './form';
import { DayField, Segments } from './parts';

/** Crear sin salir del calendario: qué es, cuándo y, si ya está, el enlace. Lo demás, en la ficha completa. */
export function QuickCard({ draft, form, errors, today, usual, clash, saving, patch, onKind, onMore, onSave, onOutside, onClose }: {
  draft: Draft; form: Form; errors: Errors; today: string; usual?: string; clash?: string; saving: boolean; patch: Patch; onKind: (kind: Form['kind']) => void; onMore: () => void; onSave: () => void; onOutside: (target: Element) => void; onClose: () => void;
}) {
  const title = useRef<HTMLInputElement>(null), task = form.kind === 'task';
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);
  return (
    <Float anchor='[data-item="draft"]' follow={`${form.day}${form.time}${form.minutes}${form.kind}`} label={draft.id ? 'Editar el pendiente' : 'Crear'} onOutside={onOutside} onClose={onClose} className="p-4 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))] sm:w-[23rem]">
      <form noValidate onSubmit={(e) => { e.preventDefault(); onSave(); }}>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <input ref={title} aria-label="Título" aria-invalid={Boolean(errors.title)} maxLength={task ? 200 : 160} autoComplete="off" placeholder={task ? '¿Qué hay que hacer?' : 'Título de la sesión'} value={form.title} onChange={(e) => patch({ title: e.target.value })} className={cx('h-10 w-full border-b-2 bg-transparent text-lg font-semibold text-ink transition-colors duration-150 outline-none placeholder:font-medium', errors.title ? 'border-bad' : 'border-line focus:border-brand')} />
            {errors.title ? <p role="alert" className="mt-1 text-xs text-bad">{errors.title}</p> : null}
          </div>
          <Button variant="ghost" size="icon" aria-label="Cerrar" title="Cerrar" className="-mr-1.5" onClick={onClose}><IconX size={18} /></Button>
        </div>
        {draft.id ? null : <Segments label="Qué es" className="mt-3" value={form.kind} onChange={onKind} options={[{ value: 'session', label: 'Sesión en línea' }, { value: 'task', label: 'Pendiente' }]} />}
        <div className="mt-3 space-y-2">
          <DayField value={form.day} today={today} onChange={(day) => patch({ day })} />
          <div className={cx('grid gap-2', !task && 'grid-cols-2')}><TimeField key={form.kind} form={form} patch={patch} />{task ? null : <LengthField form={form} patch={patch} />}</div>
          {clash ? <p className="text-xs font-medium text-warn">A esa hora ya está “{clash}”.</p> : null}
          {task ? <p className="text-xs text-muted">Solo lo ve el equipo, aquí en el panel.</p> : <><LinkField aria-label="Enlace para entrar" aria-invalid={Boolean(errors.joinUrl)} value={form.joinUrl} usual={usual} onChange={(joinUrl) => patch({ joinUrl })} />{errors.joinUrl ? <p role="alert" className="text-xs text-bad">{errors.joinUrl}</p> : null}</>}
        </div>
        <div className="mt-3 flex items-center gap-2">
          {task ? null : <Button variant="ghost" className="-ml-3" onClick={onMore}>Más opciones</Button>}
          <Button type="submit" variant="primary" className="ml-auto" loading={saving} title="Ctrl + Enter">Guardar</Button>
        </div>
      </form>
    </Float>
  );
}
