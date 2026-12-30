'use client';
import { CourseInput, type CourseStats } from '@athenea/contracts';
import { IconArrowLeft, IconChevronDown, IconChevronLeft, IconChevronRight, IconChevronUp, IconExternalLink, IconFileText, IconGripVertical, IconPlayerPlay, IconTrash } from '@tabler/icons-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useDrag } from '@/lib/arrange';
import { useDraft } from '@/lib/draft';
import { count, plural } from '@/lib/format';
import { useSave, useUnsavedGuard, without } from '@/lib/hooks';
import { courseHome } from '@/lib/training';
import type { Course } from '@/lib/types';
import { Figures, NONE, PieceThumb, away, pieceMeta, useCourseOrder, useCourses, useLessonOrder, useStats } from './course-parts';
import { LeaveDialog, useSubmitKey } from './leave';
import { Photos } from './photos';
import { SurveyResults } from './survey-results';
import { Badge, Button, Confirm, Field, LinkButton, Switch, Textarea, buttonClass, cx } from './ui';

interface Form { title: string; description: string; coverUrl: string | null; published: boolean; initial: boolean }

export function CourseEditor({ course }: { course: Course }) {
  const router = useRouter();
  const all = useCourses().data ?? [], stats = useStats().data?.courses[course.id] ?? NONE;
  const { saved, form, setForm, settle, dirty } = useDraft<Form>({ title: course.title, description: course.description ?? '', coverUrl: course.coverUrl, published: course.published, initial: course.initial });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [deleting, setDeleting] = useState(false);
  const [leaving, setLeaving] = useState<string>();
  const [uploading, setUploading] = useState(false);
  const goOn = useUnsavedGuard(dirty, setLeaving);
  useLayoutEffect(() => { window.scrollTo(0, 0); }, []);
  const patch = (change: Partial<Form>) => { setForm((f) => ({ ...f, ...change })); setErrors((e) => without(e, change)); };
  const path = `/admin/training/courses/${course.id}`;

  const save = useSave(({ sent }: { sent: Form; to?: string }) => api(path, { method: 'PUT', body: { ...sent, slug: course.slug } }), { done: 'Cambios guardados', refresh: ['courses', 'training-stats'], onSuccess: (_, { sent, to }) => { settle(sent, sent); if (to) goOn(to); } });
  const remove = useSave(() => api(path, { method: 'DELETE' }), { done: 'Capacitación eliminada', refresh: ['courses', 'training-stats'], onSuccess: () => router.replace('/panel/capacitaciones') });
  const submit = (to?: string) => {
    if (save.isPending || uploading) return;
    const result = CourseInput.safeParse(form), found: Record<string, string> = {};
    if (!form.title.trim()) found.title = 'Escribe el título';
    else if (!result.success) for (const issue of result.error.issues) found[issue.path.join('.')] ??= issue.message;
    setErrors(found);
    if (Object.keys(found).length) {
      toast.error('Falta corregir algo antes de guardar');
      requestAnimationFrame(() => document.querySelector<HTMLElement>('article [aria-invalid="true"]')?.focus());
    } else save.mutate({ sent: form, to });
  };
  useSubmitKey(() => { if (dirty && !leaving && !deleting) submit(); });

  const other = all.find((c) => c.initial && c.id !== course.id), why = away(course), at = all.findIndex((c) => c.id === course.id), move = useCourseOrder(all);
  const step = (by: -1 | 1, label: string, Icon: typeof IconChevronLeft) => <Button variant="ghost" size="icon" aria-label={label} title={label} disabled={!all[at + by]} onClick={() => void move(course.id, by < 0 ? all[at - 1]!.id : all[at + 2]?.id ?? null)}><Icon size={18} /></Button>;
  return (
    <article inert={save.isPending && Boolean(save.variables.to)} className="@container min-w-0">
      <h1 className="sr-only">{saved.title}</h1>
      <div className="mb-5 flex min-h-9 items-center gap-2">
        <Link href="/panel/capacitaciones" aria-label="Volver a las capacitaciones" className={cx(buttonClass({ variant: 'ghost', size: 'icon' }), '-ml-2 xl:hidden')}><IconArrowLeft size={18} /></Link>
        <Badge tone={why ? course.published ? 'warn' : 'idle' : 'ok'}>{why ?? 'En la página'}</Badge>
        {course.published ? <a href={courseHome(course)} target="_blank" rel="noopener" className={cx(buttonClass({ variant: 'ghost', size: 'sm' }), 'ml-auto')}><IconExternalLink size={16} aria-hidden />Ver en la página</a> : null}
      </div>

      <div className="space-y-10">
        <div className="grid gap-x-8 gap-y-5 @2xl:grid-cols-[17rem_minmax(0,1fr)]">
          <div className="@max-2xl:max-w-68"><Photos wide max={1} onBusy={setUploading} missing="Ponle una portada" alt="Portada de la capacitación" value={form.coverUrl ? [form.coverUrl] : []} onChange={(update) => setForm((f) => ({ ...f, coverUrl: update(f.coverUrl ? [f.coverUrl] : [])[0] ?? null }))} />{form.coverUrl ? null : <p className="text-xs text-muted">Mientras tanto sale una figura de ATHENEA+.</p>}</div>
          <div className="min-w-0 space-y-4">
            <Field label="Título" error={errors.title}>{(p) => <Textarea {...p} rows={1} value={form.title} maxLength={160} onChange={(e) => patch({ title: e.target.value.replace(/\n/g, ' ') })} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} className="field-sizing-content min-h-0! resize-none! py-2! text-lg! leading-snug font-semibold" />}</Field>
            <Field label="Qué se aprende" error={errors.description}>{(p) => <Textarea {...p} maxLength={5000} value={form.description} onChange={(e) => patch({ description: e.target.value })} placeholder="De la consulta al cierre por WhatsApp, paso a paso." className="field-sizing-content max-h-72 min-h-16!" />}</Field>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
              <div className="flex items-center gap-3"><Switch checked={form.published} onChange={(published) => patch({ published })} label="Publicada en la página" /><p className="text-ink">Publicada en la página</p></div>
              <div className="flex items-center gap-3"><Switch checked={form.initial} onChange={(initial) => patch({ initial })} label="Es la capacitación inicial" /><p className="text-ink">Es la capacitación inicial</p></div>
              {all.length > 1 && !form.initial ? <div role="group" aria-label="Puesto" className="flex h-9 items-center"><span className="tnum mr-1" role="status">Puesto {at + 1} de {all.length}</span>{step(-1, 'Un puesto antes', IconChevronLeft)}{step(1, 'Un puesto después', IconChevronRight)}</div> : null}
            </div>
            {form.initial ? <p className="max-w-[60ch] text-muted">Es la que ve quien quiere empezar a vender, en “Únete”: la mira, responde dos preguntas y deja sus datos. Llegan a <Link href="/panel/aspirantes" className="text-brand hover:underline">Aspirantes</Link>. Solo puede haber una{other ? `: al guardar, “${other.title}” deja de serlo` : ''}.</p> : null}
          </div>
        </div>

        <Pieces course={course} stats={stats} />
        {form.initial ? null : <SurveyResults course={course.id} survey={course.survey} finished={stats.finished} />}
        <div className="border-t border-line pt-5"><Button variant="ghost" className="-ml-3 hover:text-bad" onClick={() => setDeleting(true)}><IconTrash size={16} aria-hidden />Eliminar capacitación</Button></div>
      </div>

      <div className="sticky bottom-0 z-20 mt-8 flex items-center gap-2 border-t border-line bg-sheet py-3 max-xl:-mx-5 max-xl:px-5 sm:max-xl:-mx-8 sm:max-xl:px-8">
        <p className="mr-auto" role="status">{dirty ? <span className="text-ink">Cambios sin guardar</span> : <span className="text-muted">Todo guardado</span>}</p>
        {dirty ? <Button variant="ghost" onClick={() => { setForm(saved); setErrors({}); }}>Descartar</Button> : null}
        <Button variant="primary" loading={save.isPending || uploading} disabled={!dirty} title="Ctrl + Enter" onClick={() => submit()}>Guardar cambios</Button>
      </div>
      <LeaveDialog to={leaving} busy={save.isPending || uploading} name={saved.title} onStay={() => setLeaving(undefined)} onDiscard={(to) => { setLeaving(undefined); setForm(saved); goOn(to); }} onSave={(to) => { setLeaving(undefined); submit(to); }} />
      <Confirm open={deleting} title={`¿Eliminar ${saved.title}?`} action="Eliminar" loading={remove.isPending} onClose={() => setDeleting(false)} onConfirm={() => remove.mutate(undefined)}>Se borran {course.lessons.length ? `${plural(course.lessons.length, 'video o guía', 'videos y guías')}, ` : ''}sus cifras y las respuestas de la encuesta. No se puede recuperar. Si solo quieres que no se vea, quítala de la página.</Confirm>
    </article>
  );
}

/** Los videos y las guías, en el orden en que se ven, con cuánta gente llega a cada uno. */
function Pieces({ course, stats }: { course: Course; stats: CourseStats }) {
  const { lessons } = course, move = useLessonOrder(course), drag = useDrag('piece', lessons.map((l) => l.id), move);
  const href = `/panel/capacitaciones/${course.id}`, most = Math.max(1, ...lessons.map((l) => stats.lessons[l.id]?.people ?? 0));
  return (
    <section aria-labelledby="contenido-titulo">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-3"><h2 id="contenido-titulo" className="text-base">Videos y guías</h2>{lessons.length ? <Figures stats={stats} /> : null}</div>
      {lessons.length ? (
        <ol {...drag.zone}>
          {lessons.map((l, i) => {
            const { people, finished } = stats.lessons[l.id] ?? { people: 0, finished: 0 };
            return (
              <li key={l.id} data-drag={l.id} className={cx('group relative flex items-center gap-2 border-t border-line py-2.5', drag.before === l.id && 'before:absolute before:inset-x-0 before:-top-0.5 before:h-[3px] before:rounded-full before:bg-brand', drag.before === null && i === lessons.length - 1 && 'after:absolute after:inset-x-0 after:-bottom-0.5 after:h-[3px] after:rounded-full after:bg-brand')}>
                <Link href={`${href}/${l.id}`} {...drag.item(l.id)} aria-label={`Editar ${l.title}`} className="flex min-w-0 flex-1 cursor-grab items-center gap-4 rounded-lg active:cursor-grabbing">
                  <IconGripVertical size={18} aria-hidden className="absolute -left-5 text-muted opacity-0 transition-opacity duration-150 group-hover:opacity-100 max-md:hidden" />
                  <PieceThumb lesson={l} className="w-24 @xl:w-28" />
                  <span className="grid min-w-0 flex-1 items-center gap-x-6 gap-y-1.5 @xl:grid-cols-[minmax(0,1fr)_11rem]">
                    <span className="min-w-0"><span className="line-clamp-2 leading-snug font-medium text-ink [overflow-wrap:anywhere] group-hover:text-brand">{l.title}</span><span className="tnum block text-xs text-muted">{pieceMeta(l)}</span></span>
                    <span className="min-w-0">
                      <span className="tnum block text-xs text-muted">{people ? <><span className="text-ink">{count(people)}</span> {people === 1 ? 'entró' : 'entraron'}, <span className="text-ink">{count(finished)}</span> {finished === 1 ? 'terminó' : 'terminaron'}</> : 'Sin visitas'}</span>
                      <span aria-hidden className="relative mt-1.5 block h-1.5 overflow-hidden rounded-full bg-ink/7"><span className="absolute inset-y-0 left-0 rounded-full bg-brand/35" style={{ width: `${(people / most) * 100}%` }} /><span className="absolute inset-y-0 left-0 rounded-full bg-brand" style={{ width: `${(finished / most) * 100}%` }} /></span>
                    </span>
                  </span>
                </Link>
                {lessons.length > 1 ? <span className="flex shrink-0 max-sm:flex-col">
                  <Button variant="ghost" size="icon" aria-label={`Subir ${l.title}`} title="Subir" disabled={!i} onClick={() => void move(l.id, lessons[i - 1]!.id)}><IconChevronUp size={18} /></Button>
                  <Button variant="ghost" size="icon" aria-label={`Bajar ${l.title}`} title="Bajar" disabled={i === lessons.length - 1} onClick={() => void move(l.id, lessons[i + 2]?.id ?? null)}><IconChevronDown size={18} /></Button>
                </span> : null}
              </li>
            );
          })}
        </ol>
      ) : <p className="mb-4 text-muted">Todavía no tiene nada. Agrega el primer video o la primera guía.</p>}
      <div className={cx('flex flex-wrap gap-2', lessons.length > 0 && 'border-t border-line pt-4')}>
        <LinkButton href={`${href}/nuevo-video`}><IconPlayerPlay size={16} aria-hidden />Agregar video</LinkButton>
        <LinkButton href={`${href}/nueva-guia`}><IconFileText size={16} aria-hidden />Agregar guía</LinkButton>
      </div>
    </section>
  );
}
