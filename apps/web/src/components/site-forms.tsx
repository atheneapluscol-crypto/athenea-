'use client';
import { IconArrowDown, IconArrowUp, IconPlus, IconTrash } from '@tabler/icons-react';
import { SiteSettings, type SiteKey, type SiteValue } from '@athenea/contracts';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useSave, useUnsavedGuard } from '@/lib/hooks';
import type { Site } from '@/lib/types';
import { ImageInput } from './image-input';
import { Button, Empty, Field, Frame, Input, SaveBar, Select, Switch, Textarea, Thumb } from './ui';

/** Valida con las mismas reglas del servidor antes de enviar. */
function useSection<K extends SiteKey>(key: K, site: Site) {
  const [saved, setSaved] = useState<SiteValue<K>>(site[key]);
  const [value, setValue] = useState(saved);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const dirty = JSON.stringify(value) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);
  const save = useSave((body: SiteValue<K>) => api<SiteValue<K>>(`/admin/site/${key}`, { method: 'PUT', body }), { done: 'Guardado', refresh: ['site'], onSuccess: (stored) => { setSaved(stored); setValue(stored); } });
  const submit = () => {
    const result = SiteSettings[key].safeParse(value);
    if (result.success) { setErrors({}); save.mutate(value); return; }
    setErrors(Object.fromEntries(result.error.issues.map((i) => [i.path.join('.'), i.path.at(-1) === 'whatsapp' ? 'Escribe un número válido, por ejemplo 300 123 4567' : i.code === 'invalid_format' ? 'Pega un enlace completo, que empiece por https://' : 'Este campo es obligatorio'])));
    toast.error('Falta corregir algo antes de guardar');
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  };
  const bar = <SaveBar dirty={dirty} saving={save.isPending} onSave={submit} onDiscard={() => { setValue(saved); setErrors({}); }} />;
  return { value, setValue, errors, bar, patch: (change: Partial<SiteValue<K>>) => setValue((v) => ({ ...v, ...change })) };
}
const Body = ({ children }: { children: ReactNode }) => <div className="max-w-2xl space-y-5">{children}</div>;
type Props = { site: Site };

function Hero({ site }: Props) {
  const { value: v, patch, errors, bar, setValue } = useSection('hero', site);
  const image = (key: 'bannerUrl' | 'bannerMobileUrl' | 'logoUrl', label: string, hint: string) => (
    <div><p className="font-medium text-ink">{label}</p><p className="mb-2 text-xs text-muted">{hint}</p><ImageInput max={1} value={v[key] ? [v[key]] : []} onChange={(update) => setValue((c) => ({ ...c, [key]: update(c[key] ? [c[key]] : [])[0] ?? null }))} /></div>
  );
  return (
    <><Body>
      {v.bannerUrl ? <Thumb src={v.bannerUrl} className="aspect-[4/1] w-full" /> : null}
      <Field label="Título" hint="Va debajo del logo animado." error={errors.title}>{(p) => <Input {...p} maxLength={120} value={v.title} onChange={(e) => patch({ title: e.target.value })} />}</Field>
      <Field label="Lema" hint="De dos a cuatro palabras separadas por comas entran una por una con el logo. Una frase larga se muestra normal." error={errors.subtitle}>{(p) => <Input {...p} maxLength={500} value={v.subtitle ?? ''} onChange={(e) => patch({ subtitle: e.target.value })} />}</Field>
      {image('bannerUrl', 'Banner de temporada', 'Opcional. Aparece debajo de la portada animada. Para computador, ideal 1920 x 480.')}
      {image('bannerMobileUrl', 'Banner para celular', 'Opcional, ideal 1080 x 1080. Si falta, se recorta el otro.')}
      {image('logoUrl', 'Logo del menú', 'Opcional. Reemplaza el de arriba a la izquierda. Cuadrado, mínimo 512 x 512.')}
    </Body>{bar}</>
  );
}

function Announcement({ site }: Props) {
  const { value: v, patch, errors, bar } = useSection('announcement', site);
  const color = (key: 'background' | 'color', label: string) => <Field label={label} error={errors[key]}>{(p) => <span className="flex gap-2"><input type="color" aria-label={`${label}, selector`} value={v[key]} onChange={(e) => patch({ [key]: e.target.value })} className="h-9 w-11 shrink-0 cursor-pointer rounded-lg border border-line-strong bg-sheet p-1" /><Input {...p} value={v[key]} maxLength={7} onChange={(e) => patch({ [key]: e.target.value })} /></span>}</Field>;
  return (
    <><Body>
      <div aria-hidden className="rounded-lg px-4 py-2.5 text-center font-medium [overflow-wrap:anywhere]" style={{ background: v.background, color: v.color, opacity: v.enabled ? 1 : 0.4 }}>{v.text || 'Tu anuncio'}</div>
      <div className="flex items-center gap-2.5"><Switch checked={v.enabled} onChange={(enabled) => patch({ enabled })} label="Mostrar la barra" />Mostrar la barra</div>
      <Field label="Texto" error={errors.text}>{(p) => <Input {...p} maxLength={200} value={v.text} onChange={(e) => patch({ text: e.target.value })} />}</Field>
      <div className="grid grid-cols-2 gap-4">{color('background', 'Color de fondo')}{color('color', 'Color del texto')}</div>
    </Body>{bar}</>
  );
}

const DAYS = [['monday', 'Lunes'], ['tuesday', 'Martes'], ['wednesday', 'Miércoles'], ['thursday', 'Jueves'], ['friday', 'Viernes'], ['saturday', 'Sábado'], ['sunday', 'Domingo']] as const;
function Contact({ site }: Props) {
  const { value: v, patch, errors, bar } = useSection('contact', site);
  const setDay = (day: (typeof DAYS)[number][0], change: object) => patch({ hours: { ...v.hours, [day]: { ...v.hours[day], ...change } } });
  return (
    <><Body>
      <Field label="WhatsApp" error={errors.whatsapp} hint="Aquí llegan todas las consultas de la página. Revísalo dos veces.">{(p) => <Input {...p} inputMode="tel" className="tnum" value={v.whatsapp} onChange={(e) => patch({ whatsapp: e.target.value })} />}</Field>
      {(['instagram', 'facebook', 'tiktok'] as const).map((k) => <Field key={k} label={{ instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok' }[k]} error={errors[k]}>{(p) => <Input {...p} type="url" placeholder="https://" value={v[k] ?? ''} onChange={(e) => patch({ [k]: e.target.value || null })} />}</Field>)}
      <fieldset><legend className="mb-1.5 font-medium text-ink">Horario</legend>
        <ul className="divide-y divide-line border-y border-line">{DAYS.map(([day, label]) => { const h = v.hours[day]; return (
          <li key={day} className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-2 py-2"><Switch checked={h.open} onChange={(open) => setDay(day, { open })} label={`${label} abierto`} /><span className="w-20 text-ink">{label}</span>
            {h.open ? <span className="ml-auto flex items-center gap-2 max-sm:ml-0 max-sm:w-full"><Input type="time" required aria-label={`${label}, abre`} className="tnum sm:w-30" value={h.from} onChange={(e) => setDay(day, { from: e.target.value })} />a<Input type="time" required aria-label={`${label}, cierra`} className="tnum sm:w-30" value={h.to} onChange={(e) => setDay(day, { to: e.target.value })} /></span> : <span className="ml-auto text-muted">Cerrado</span>}</li>); })}</ul>
      </fieldset>
    </Body>{bar}</>
  );
}

function ListEditor<T>({ items, onChange, create, add, empty, name, children }: { items: T[]; onChange: (items: T[]) => void; create: () => T; add: string; empty: string; name: (item: T, i: number) => string; children: (item: T, set: (change: Partial<T>) => void, index: number) => ReactNode }) {
  const move = (i: number, by: number) => { const next = [...items]; next.splice(i + by, 0, ...next.splice(i, 1)); onChange(next); };
  return (
    <div className="max-w-3xl">
      <Frame>{items.length ? <ol className="divide-y divide-line">{items.map((item, i) => (
        <li key={i} className="flex gap-3 p-4 max-sm:flex-col sm:gap-4"><div className="min-w-0 flex-1 space-y-3">{children(item, (change) => onChange(items.map((x, n) => (n === i ? { ...x, ...change } : x))), i)}</div>
          <div className="flex sm:flex-col"><Button variant="ghost" size="icon" aria-label={`Subir ${name(item, i)}`} disabled={i === 0} onClick={() => move(i, -1)}><IconArrowUp size={16} /></Button><Button variant="ghost" size="icon" aria-label={`Bajar ${name(item, i)}`} disabled={i === items.length - 1} onClick={() => move(i, 1)}><IconArrowDown size={16} /></Button><Button variant="ghost" size="icon" aria-label={`Quitar ${name(item, i)}`} onClick={() => onChange(items.filter((_, n) => n !== i))}><IconTrash size={16} /></Button></div></li>))}</ol> : <Empty title={empty} />}</Frame>
      <Button className="mt-3" onClick={() => onChange([...items, create()])}><IconPlus size={16} />{add}</Button>
    </div>
  );
}

function Faqs({ site }: Props) {
  const { value, setValue, errors, bar } = useSection('faqs', site);
  return <><ListEditor items={value} onChange={setValue} create={() => ({ question: '', answer: '' })} add="Agregar pregunta" empty="Sin preguntas todavía" name={(f, i) => f.question || `pregunta ${i + 1}`}>
    {(f, set, i) => <><Input aria-label={`Pregunta ${i + 1}`} aria-invalid={errors[`${i}.question`] ? true : undefined} maxLength={300} placeholder="Pregunta" className="font-medium" value={f.question} onChange={(e) => set({ question: e.target.value })} /><Textarea aria-label={`Respuesta ${i + 1}`} aria-invalid={errors[`${i}.answer`] ? true : undefined} maxLength={3000} placeholder="Respuesta" value={f.answer} onChange={(e) => set({ answer: e.target.value })} /></>}
  </ListEditor>{bar}</>;
}

function Tools({ site }: Props) {
  const { value, setValue, errors, bar } = useSection('tools', site);
  return <><p className="mb-4 max-w-[65ch] text-muted">Formularios y trámites para distribuidores: registro de ventas, referidos, solicitud de publicidad.</p>
    <ListEditor items={value} onChange={setValue} create={() => ({ title: '', description: null, action: { type: 'url' as const, url: '' } })} add="Agregar gestión" empty="Sin gestiones todavía" name={(t, i) => t.title || `gestión ${i + 1}`}>
      {(t, set, i) => <>
        <Input aria-label={`Título ${i + 1}`} aria-invalid={errors[`${i}.title`] ? true : undefined} maxLength={120} placeholder="Título" className="font-medium" value={t.title} onChange={(e) => set({ title: e.target.value })} />
        <Textarea aria-label={`Descripción ${i + 1}`} maxLength={2000} placeholder="Para qué sirve (opcional)" className="min-h-16" value={t.description ?? ''} onChange={(e) => set({ description: e.target.value })} />
        <div className="grid gap-2 sm:grid-cols-[11rem_minmax(0,1fr)]">
          <Select aria-label={`Al pulsar ${i + 1}`} value={t.action.type} onChange={(e) => set({ action: { url: { type: 'url' as const, url: '' }, whatsapp: { type: 'whatsapp' as const, message: '' }, referral: { type: 'referral' as const } }[e.target.value as typeof t.action.type] })}><option value="url">Abre un enlace</option><option value="whatsapp">Escribe por WhatsApp</option><option value="referral">Registro de referidos</option></Select>
          {t.action.type === 'url' ? <Input aria-label={`Enlace ${i + 1}`} aria-invalid={errors[`${i}.action.url`] ? true : undefined} type="url" placeholder="https://forms.gle/…" value={t.action.url} onChange={(e) => set({ action: { type: 'url', url: e.target.value } })} />
            : t.action.type === 'referral' ? <p className="self-center text-muted">Lleva al formulario de la página. Los registros llegan a Referidos.</p>
            : <Input aria-label={`Mensaje ${i + 1}`} aria-invalid={errors[`${i}.action.message`] ? true : undefined} maxLength={500} placeholder="Hola, quiero agendar una capacitación" value={t.action.message} onChange={(e) => set({ action: { type: 'whatsapp', message: e.target.value } })} />}
        </div></>}
    </ListEditor>{bar}</>;
}

function Legal({ site }: Props) {
  const { value: v, patch, errors, bar } = useSection('legal', site);
  return (
    <><div className="max-w-3xl space-y-5">
      <Field label="Versión" error={errors.version} hint="Por ejemplo, la fecha de la última actualización.">{(p) => <Input {...p} maxLength={40} className="max-w-64" value={v.version} onChange={(e) => patch({ version: e.target.value })} />}</Field>
      <Field label="Términos y condiciones" error={errors.terms}>{(p) => <Textarea {...p} rows={14} maxLength={60_000} value={v.terms} onChange={(e) => patch({ terms: e.target.value })} />}</Field>
      <Field label="Política de privacidad" error={errors.privacy}>{(p) => <Textarea {...p} rows={14} maxLength={60_000} value={v.privacy} onChange={(e) => patch({ privacy: e.target.value })} />}</Field>
    </div>{bar}</>
  );
}
export const SITE_FORMS: Record<string, ((props: Props) => ReactNode) | undefined> = { portada: Hero, anuncio: Announcement, contacto: Contact, preguntas: Faqs, gestiones: Tools, legales: Legal };
