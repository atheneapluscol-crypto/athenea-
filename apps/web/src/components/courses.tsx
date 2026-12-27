'use client';
import type { LessonKind } from '@athenea/contracts';
import { IconArrowDown, IconArrowUp, IconFileText, IconPlayerPlay, IconPlus, IconX } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useSave, useUnsavedGuard } from '@/lib/hooks';
import { parseVideo, videoLink } from '@/lib/training';
import type { Course, Lesson } from '@/lib/types';
import { DocumentInput, ImageInput } from './image-input';
import { Badge, Button, Confirm, Empty, Field, Frame, Input, PageHeader, SaveBar, Section, Switch, Textarea } from './ui';

export const useCourses = () => useQuery({ queryKey: ['courses'], queryFn: () => api<Course[]>('/admin/training/courses') });
const NEW = { video: 'new-video', guide: 'new-guide' } as const;
const minutes = (s: number) => (s ? `${Math.max(1, Math.round(s / 60))} min` : '');

export function CourseEditor({ course }: { course: Course }) {
  const router = useRouter();
  const pick = (c: Course) => ({ title: c.title, description: c.description ?? '', coverUrl: c.coverUrl, published: c.published });
  const [saved, setSaved] = useState(() => pick(course));
  const [form, setForm] = useState(saved);
  const [open, setOpen] = useState<string>();
  const [deleting, setDeleting] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);
  const path = `/admin/training/courses/${course.id}`;
  const save = useSave(() => api(path, { method: 'PUT', body: { ...form, slug: course.slug, position: course.position } }), { done: 'Capacitación guardada', refresh: ['courses'], onSuccess: () => setSaved(form) });
  const remove = useSave(() => api(path, { method: 'DELETE' }), { done: 'Capacitación eliminada', refresh: ['courses'], onSuccess: () => router.replace('/panel/capacitaciones') });
  const reorder = useSave((ids: string[]) => api(`${path}/lessons/order`, { method: 'PUT', body: { ids } }), { refresh: ['courses'] });
  const adding = open === NEW.video ? 'video' as const : open === NEW.guide ? 'guide' as const : null;
  const move = (index: number, by: number) => { const ids = course.lessons.map((l) => l.id); ids.splice(index + by, 0, ...ids.splice(index, 1)); reorder.mutate(ids); };
  return (
    <>
      <PageHeader title={saved.title} back={{ href: '/panel/capacitaciones', label: 'Capacitaciones' }}><Badge tone={saved.published ? 'ok' : 'warn'}>{saved.published ? 'Publicada' : 'Borrador'}</Badge></PageHeader>
      <div className="max-w-3xl space-y-7">
        <Section title="Información">
          <div className="space-y-4">
            <Field label="Título">{(p) => <Input {...p} maxLength={160} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />}</Field>
            <Field label="Descripción">{(p) => <Textarea {...p} maxLength={5000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />}</Field>
            <div><p className="mb-1.5 font-medium text-ink">Portada</p><ImageInput max={1} value={form.coverUrl ? [form.coverUrl] : []} onChange={(update) => setForm((f) => ({ ...f, coverUrl: update(f.coverUrl ? [f.coverUrl] : [])[0] ?? null }))} /></div>
            <div className="flex items-center gap-2.5"><Switch checked={form.published} onChange={(published) => setForm({ ...form, published })} label="Publicada en la página" />Publicada en la página</div>
          </div>
        </Section>
        <Section title="Videos y guías" description="Se guardan por separado y aparecen en este orden.">
          <Frame>
            {course.lessons.length ? (
              <ol className="divide-y divide-line">{course.lessons.map((l, i) => (
                <li key={l.id}>{open === l.id ? <LessonEditor lesson={l} courseId={course.id} close={() => setOpen(undefined)} /> : (
                  <div className="flex items-center gap-2 px-4 py-2">
                    <span className="tnum w-5 text-muted">{i + 1}</span>{l.videoId ? <IconPlayerPlay size={18} aria-hidden className="shrink-0 text-muted" /> : <IconFileText size={18} aria-hidden className="shrink-0 text-muted" />}<span className="min-w-0 flex-1"><span className="block truncate font-medium text-ink">{l.title}</span><span className="block text-xs text-muted">{[l.videoId ? 'Video' : l.documentUrl ? 'Guía en PDF' : l.body ? 'Guía' : 'Guía vacía', minutes(l.durationSeconds)].filter(Boolean).join(', ')}</span></span>
                    <Button variant="ghost" size="icon" aria-label={`Subir ${l.title}`} disabled={i === 0 || reorder.isPending} onClick={() => move(i, -1)}><IconArrowUp size={16} /></Button>
                    <Button variant="ghost" size="icon" aria-label={`Bajar ${l.title}`} disabled={i === course.lessons.length - 1 || reorder.isPending} onClick={() => move(i, 1)}><IconArrowDown size={16} /></Button>
                    <Button size="sm" aria-label={`Editar ${l.title}`} onClick={() => setOpen(l.id)}>Editar</Button>
                  </div>)}</li>))}</ol>
            ) : adding ? null : <Empty title="Todavía no hay nada">Agrega el primer video o la primera guía.</Empty>}
            {adding ? <LessonEditor key={adding} kind={adding} courseId={course.id} close={() => setOpen(undefined)} /> : null}
          </Frame>
          {adding ? null : <div className="mt-3 flex flex-wrap gap-2"><Button onClick={() => setOpen(NEW.video)}><IconPlayerPlay size={16} />Agregar video</Button><Button onClick={() => setOpen(NEW.guide)}><IconFileText size={16} />Agregar guía</Button></div>}
        </Section>
        <Section title="Eliminar" description="Borra la capacitación con todos sus videos y guías." action={<Button variant="danger" onClick={() => setDeleting(true)}>Eliminar capacitación</Button>}>{null}</Section>
      </div>
      <SaveBar dirty={dirty} saving={save.isPending} onSave={() => (form.title.trim() ? save.mutate(undefined) : toast.error('Escribe el título'))} onDiscard={() => setForm(saved)} />
      <Confirm open={deleting} title={`¿Eliminar ${saved.title}?`} action="Eliminar" loading={remove.isPending} onClose={() => setDeleting(false)} onConfirm={() => remove.mutate(undefined)}>Se borran también sus {course.lessons.length} videos y guías. No se puede recuperar.</Confirm>
    </>
  );
}

function LessonEditor({ lesson, kind = lesson?.videoId ? 'video' : 'guide', courseId, close }: { lesson?: Lesson; kind?: LessonKind; courseId: string; close: () => void }) {
  const isVideo = kind === 'video', word = isVideo ? 'video' : 'guía';
  const [form, setForm] = useState({ title: lesson?.title ?? '', summary: lesson?.summary ?? '', body: lesson?.body ?? '', video: videoLink(lesson?.videoId ?? null), documentUrl: lesson?.documentUrl ?? '', minutes: lesson?.durationSeconds ? String(Math.round(lesson.durationSeconds / 60)) : '', resources: lesson?.resources ?? [] });
  const videoId = parseVideo(form.video);
  const videoError = form.video.trim() && !videoId ? 'No se reconoce el video. Pega el enlace de YouTube o de Bunny.' : undefined;
  const empty = isVideo ? !videoId : !form.documentUrl.trim() && !form.body.trim();
  const save = useSave(() => api(lesson ? `/admin/training/lessons/${lesson.id}` : `/admin/training/courses/${courseId}/lessons`, {
    method: lesson ? 'PUT' : 'POST', body: { title: form.title, summary: form.summary, body: form.body, videoId: isVideo ? videoId : null, documentUrl: form.documentUrl.trim() || null, durationSeconds: (Number(form.minutes) || 0) * 60, resources: form.resources.filter((r) => r.title.trim() || r.url.trim()) },
  }), { done: isVideo ? 'Video guardado' : 'Guía guardada', refresh: ['courses'], onSuccess: close });
  const remove = useSave(() => api(`/admin/training/lessons/${lesson?.id}`, { method: 'DELETE' }), { done: isVideo ? 'Video eliminado' : 'Guía eliminada', refresh: ['courses'], onSuccess: close });
  const setResource = (i: number, change: object) => setForm((f) => ({ ...f, resources: f.resources.map((r, n) => (n === i ? { ...r, ...change } : r)) }));
  return (
    <form className="space-y-4 bg-wash p-4 sm:p-5" onSubmit={(e) => { e.preventDefault(); if (videoError) return; if (empty) toast.error(isVideo ? 'Pega el enlace del video' : 'Sube el PDF o escribe la guía'); else save.mutate(undefined); }}>
      <Field label={isVideo ? 'Título del video' : 'Título de la guía'}>{(p) => <Input {...p} required autoFocus maxLength={160} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />}</Field>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem]">
        {isVideo
          ? <Field label="Enlace del video" error={videoError} hint="De YouTube o de Bunny Stream">{(p) => <Input {...p} value={form.video} onChange={(e) => setForm({ ...form, video: e.target.value })} />}</Field>
          : <div><p className="mb-1.5 font-medium text-ink">PDF de la guía</p><DocumentInput value={form.documentUrl} onChange={(documentUrl) => setForm((f) => ({ ...f, documentUrl }))} /></div>}
        <Field label={isVideo ? 'Minutos' : 'Min. de lectura'}>{(p) => <Input {...p} type="number" min={0} max={1440} step={1} value={form.minutes} onChange={(e) => setForm({ ...form, minutes: e.target.value })} />}</Field>
      </div>
      <Field label="Resumen">{(p) => <Input {...p} maxLength={1000} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} />}</Field>
      <Field label={isVideo ? 'Notas del video (opcional)' : 'Guía escrita'} hint={isVideo ? undefined : 'Sirve sola o junto al PDF. Un renglón en MAYÚSCULAS sale como título y uno que empiece por guion, como lista.'}>{(p) => <Textarea {...p} rows={7} maxLength={50_000} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />}</Field>
      <fieldset><legend className="mb-1.5 font-medium text-ink">Material para descargar</legend>
        <ul className="space-y-2">{form.resources.map((r, i) => <li key={i} className="flex gap-2"><Input aria-label={`Nombre del material ${i + 1}`} required maxLength={120} placeholder="Nombre" value={r.title} onChange={(e) => setResource(i, { title: e.target.value })} /><Input aria-label={`Enlace del material ${i + 1}`} required type="url" placeholder="https://" value={r.url} onChange={(e) => setResource(i, { url: e.target.value })} /><Button variant="ghost" size="icon" aria-label={`Quitar material ${i + 1}`} onClick={() => setForm((f) => ({ ...f, resources: f.resources.filter((_, n) => n !== i) }))}><IconX size={16} /></Button></li>)}</ul>
        {form.resources.length < 20 ? <Button size="sm" variant="ghost" className="mt-1 -ml-3 text-brand!" onClick={() => setForm((f) => ({ ...f, resources: [...f.resources, { title: '', url: '' }] }))}><IconPlus size={15} />Agregar material</Button> : null}
      </fieldset>
      <div className="flex flex-wrap gap-2">
        {lesson ? <Button variant="danger" loading={remove.isPending} onClick={() => { if (window.confirm(`¿Eliminar ${isVideo ? 'el' : 'la'} ${word} "${lesson.title}"?`)) remove.mutate(undefined); }}>Eliminar</Button> : null}
        <span className="ml-auto flex gap-2"><Button variant="ghost" onClick={close}>Cancelar</Button><Button type="submit" variant="primary" loading={save.isPending}>Guardar {word}</Button></span>
      </div>
    </form>
  );
}
