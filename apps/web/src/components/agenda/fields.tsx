'use client';
import { IconCopy, IconExternalLink, IconLink } from '@tabler/icons-react';
import { useState } from 'react';
import { parseTime, platform, timeName } from '@/lib/live';
import { Picker } from '../picker';
import { Button, Input, buttonClass, cx } from '../ui';
import type { Form, Patch } from './form';
import { lengthName } from './parts';

const LENGTHS = [30, 45, 60, 90, 120, 180], ALL_DAY = 'todo';
const HOURS = Array.from({ length: 32 }, (_, i) => `${String(6 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

/** La hora se elige o se escribe como se dice: "7:15 pm". Un pendiente también puede ser de todo el día. */
export function TimeField({ form, patch, id }: { form: Form; patch: Patch; id?: string }) {
  const [wrong, setWrong] = useState(false), task = form.kind === 'task';
  const set = (text: string) => { if (text === ALL_DAY) { setWrong(false); return patch({ time: null }); } const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(text) ? text : parseTime(text); setWrong(!time); if (time) patch({ time }); };
  return (
    <div className="min-w-0">
      <Picker id={id} label="Hora" custom invalid={wrong} value={form.time ?? ALL_DAY} options={[...(task ? [{ value: ALL_DAY, label: 'Todo el día' }] : []), ...[...new Set([...HOURS, ...(form.time ? [form.time] : [])])].sort().map((h) => ({ value: h, label: timeName(h) }))]} onChange={set} />
      {wrong ? <p role="alert" className="mt-1 text-xs text-bad">Escríbela como 7:15 pm</p> : null}
    </div>
  );
}
export const LengthField = ({ form, patch, id }: { form: Form; patch: Patch; id?: string }) => (
  <Picker id={id} label="Duración" align="right" value={String(form.minutes)} options={[...new Set([...LENGTHS, form.minutes])].sort((a, b) => a - b).map((m) => ({ value: String(m), label: lengthName(m) }))} onChange={(m) => patch({ minutes: Number(m) })} />
);

/** Pegar el enlace, crear la reunión o usar el mismo de la última. */
export function LinkField({ value, usual, onChange, onEnter, ...props }: { value: string; usual?: string; onChange: (url: string) => void; onEnter?: () => void; id?: string; 'aria-label'?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) {
  const where = platform(value), small = cx(buttonClass({ variant: 'ghost', size: 'sm' }));
  return (
    <div>
      <span className="relative block"><IconLink size={16} aria-hidden className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" /><Input {...props} type="url" spellCheck={false} maxLength={2000} placeholder="Pega el enlace de Meet o Zoom" value={value} onFocus={(e) => e.target.select()} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (onEnter && e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); onEnter(); } }} className="bg-sheet pl-9!" /></span>
      <div className="mt-1 -ml-3 flex flex-wrap">
        {value.trim() ? where ? <a href={value} target="_blank" rel="noopener" className={small}><IconExternalLink size={16} aria-hidden />Probar en {where}</a> : null
          : <><a href="https://meet.new" target="_blank" rel="noopener" className={small}><IconExternalLink size={16} aria-hidden />Crear en Meet</a>{usual ? <Button size="sm" variant="ghost" title={usual} onClick={() => onChange(usual)}><IconCopy size={16} aria-hidden />Usar el último</Button> : null}</>}
      </div>
    </div>
  );
}
