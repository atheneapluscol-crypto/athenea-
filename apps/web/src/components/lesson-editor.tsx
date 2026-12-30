'use client';
import { HttpUrl, LessonInput, transcriptLines, transcriptText, type LessonKind } from '@athenea/contracts';
import { IconArrowLeft, IconExternalLink, IconFileText, IconFileUpload, IconLink, IconPlayerPlay, IconPlus, IconTrash, IconUpload, IconX } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { GUIDES } from '@/guides';
import { api } from '@/lib/api';
import { useDraft } from '@/lib/draft';
import { plural } from '@/lib/format';
import { useAlive, useSave, useUnsavedGuard, without } from '@/lib/hooks';
import { usePlayback } from '@/lib/progress';
import { autoplay, lessonPath, parseVideo, videoLink } from '@/lib/training';
import type { Course, Lesson } from '@/lib/types';
import { useStats } from './course-parts';
import { LeaveDialog, useSubmitKey } from './leave';
import { Picker } from './picker';
import { Leaf, usePdf } from './site/pdf';
import { Sheets } from './site/pieces';
import { Prose, Steps } from './site/prose';
import { Button, Confirm, Field, Input, Textarea, buttonClass, cx } from './ui';
import { uploadFile } from './upload';

export const NEW = { 'nuevo-video': 'video', 'nueva-guia': 'guide' } as const satisfies Record<string, LessonKind>;
const WORD = { video: 'video', guide: 'guía' } as const;
interface Form { title: string; summary: string; body: string; video: string; documentUrl: string; guide: string; minutes: string; transcript: string; resources: { title: string; url: string }[] }
const from = (l?: Lesson): Form => ({ title: l?.title ?? '', summary: l?.summary ?? '', body: l?.body ?? '', video: videoLink(l?.videoId ?? null), documentUrl: l?.documentUrl ?? '', guide: l?.guide ?? '', minutes: l?.durationSeconds ? String(Math.round(l.durationSeconds / 60)) : '', transcript: l?.transcript ?? '', resources: l?.resources ?? [] });
const PAGE_MINUTES = 1.5, WORDS_MINUTE = 200, GUIDE_MINUTES = '3';
const GUIDE_OPTIONS = [{ value: '', label: 'Ninguna' }, ...Object.entries(GUIDES).map(([value, { title: label }]) => ({ value, label }))];

export function LessonEditor({ course, lesson, kind }: { course: Course; lesson?: Lesson; kind: LessonKind }) {
  const router = useRouter(), isVideo = kind === 'video', word = WORD[kind], back = `/panel/capacitaciones/${course.id}`;
  const seen = useStats().data?.courses[course.id]?.lessons[lesson?.id ?? ''];
  const { saved, form, setForm, settle, dirty } = useDraft(() => from(lesson));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [leaving, setLeaving] = useState<string>();
  const [deleting, setDeleting] = useState(false);
  // Los minutos se calculan solos mientras nadie los escriba; en algo ya guardado, solo si se cambia el archivo
  const [auto, setAuto] = useState(!lesson);
  const [pages, setPages] = useState(0);
  // Al descartar, lo que recibe archivos empieza de nuevo: si estaba subiendo uno, ya no lo trae. Mientras sube no se guarda, para no dejarlo por fuera
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState<Record<string, boolean>>({}), opening = Object.values(busy).some(Boolean), wait = (what: string) => (on: boolean) => setBusy((b) => ({ ...b, [what]: on }));
  const goOn = useUnsavedGuard(dirty, setLeaving);
  useLayoutEffect(() => { window.scrollTo(0, 0); }, []);
  const patch = (change: Partial<Form>) => { setForm((f) => ({ ...f, ...change })); setErrors((e) => without(e, change)); };
  const videoId = parseVideo(form.video);

  useEffect(() => {
    if (isVideo || !auto) return;
    const minutes = Math.round(pages * PAGE_MINUTES + form.body.split(/\s+/).filter(Boolean).length / WORDS_MINUTE);
    setForm((f) => ({ ...f, minutes: pages || f.body.trim() ? String(Math.max(1, minutes)) : '' }));
  }, [isVideo, auto, pages, form.body, setForm]);

  const save = useSave(({ body }: { body: object; was: Form; sent: Form; to?: string }) => api<Lesson>(lesson ? `/admin/training/lessons/${lesson.id}` : `/admin/training/courses/${course.id}/lessons`, { method: lesson ? 'PUT' : 'POST', body }), {
    done: lesson ? 'Cambios guardados' : isVideo ? 'Video agregado' : 'Guía agregada', refresh: ['courses', 'training-stats'],
    onSuccess: (_, { was, sent, to }) => { settle(was, sent); if (to || !lesson) goOn(to ?? back); },
  });
  const remove = useSave(() => api(`/admin/training/lessons/${lesson?.id}`, { method: 'DELETE' }), { done: isVideo ? 'Video eliminado' : 'Guía eliminada', refresh: ['courses', 'training-stats'], onSuccess: () => router.replace(back) });
  const submit = (to?: string) => {
    if (save.isPending || opening) return;
    // Lo pegado de YouTube o escrito a la carrera queda como se guarda: una frase por renglón
    const sent = { ...form, transcript: transcriptText(transcriptLines(form.transcript)) || form.transcript.trim(), resources: form.resources.filter((r) => r.title.trim() || r.url.trim()) }, documentUrl = form.documentUrl.trim() || null, found: Record<string, string> = {};
    const body = { title: form.title, summary: form.summary, body: form.body, videoId: isVideo ? videoId : null, documentUrl, guide: form.guide || null, durationSeconds: (Number(form.minutes) || 0) * 60, transcript: isVideo ? sent.transcript : null, resources: sent.resources };
    const result = LessonInput.safeParse(body);
    if (!result.success) for (const issue of result.error.issues) found[issue.path[0] === 'resources' ? 'resources' : String(issue.path[0])] ??= issue.path[0] === 'resources' ? 'Cada material necesita un nombre y un enlace completo, que empiece por https://' : issue.message;
    if (!form.title.trim()) found.title = `Escribe el título ${isVideo ? 'del video' : 'de la guía'}`;
    if (isVideo && !videoId) found.videoId = form.video.trim() ? 'No se reconoce el video. Pega el enlace de YouTube o de Bunny.' : 'Pega el enlace del video';
    if (!isVideo && !documentUrl && !form.guide && !form.body.trim()) found.documentUrl = 'Escoge una guía interactiva, sube el PDF o escríbela abajo';
    setErrors(found);
    if (Object.keys(found).length) {
      toast.error(Object.values(found)[0]!);
      requestAnimationFrame(() => document.querySelector<HTMLElement>('article [aria-invalid="true"]')?.focus());
    } else save.mutate({ body, was: form, sent, to });
  };
  useSubmitKey(() => { if (dirty && !leaving && !deleting) submit(); });

  const setVideo = (video: string) => {
    patch({ video });
    const id = parseVideo(video);
    if (!id || id === videoId) return;
    setAuto(true); setErrors((e) => without(e, { videoId: id }));
    // El título que ya tiene en YouTube es un buen comienzo
    if (id.length === 11) fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(videoLink(id))}`).then((r) => (r.ok ? r.json() : null)).then((data: { title?: string } | null) => { if (data?.title) setForm((f) => (f.title.trim() || parseVideo(f.video) !== id ? f : { ...f, title: data.title!.slice(0, 160) })); }).catch(() => undefined);
  };
  return (
    <article inert={save.isPending && (!lesson || Boolean(save.variables.to))} className="@container min-w-0">
      <h1 className="sr-only">{saved.title || (isVideo ? 'Nuevo video' : 'Nueva guía')}</h1>
      <div className="mb-5 flex min-h-9 items-center gap-2">
        <Link href={back} aria-label={`Volver a ${course.title}`} className={cx(buttonClass({ variant: 'ghost', size: 'icon' }), '-ml-2 xl:hidden')}><IconArrowLeft size={18} /></Link>
        {lesson ? <p className="tnum text-muted">{seen?.people ? <><span className="font-medium text-ink">{plural(seen.people, 'persona', 'personas')}</span> {seen.people === 1 ? 'entró' : 'entraron'} y {seen.finished ? <span className="font-medium text-ink">{seen.finished}</span> : 'ninguna'} {isVideo ? 'lo' : 'la'} {seen.finished > 1 ? 'terminaron' : 'terminó'}</> : 'Todavía sin visitas'}</p>
          : <div role="group" aria-label="Qué vas a agregar" className="flex rounded-lg bg-ink/6 p-0.5">{(['video', 'guide'] as const).map((k) => <Link key={k} replace href={`${back}/${k === 'video' ? 'nuevo-video' : 'nueva-guia'}`} aria-current={k === kind ? 'page' : undefined} className={cx('flex h-8 items-center gap-1.5 rounded-md px-3 font-medium transition-colors duration-150 pointer-coarse:h-10', k === kind ? 'bg-sheet text-ink shadow-button' : 'text-muted hover:text-ink')}>{k === 'video' ? <IconPlayerPlay size={16} aria-hidden /> : <IconFileText size={16} aria-hidden />}{k === 'video' ? 'Video' : 'Guía'}</Link>)}</div>}
        {lesson && course.published ? <a href={lessonPath(course, lesson)} target="_blank" rel="noopener" className={cx(buttonClass({ variant: 'ghost', size: 'sm' }), 'ml-auto')}><IconExternalLink size={16} aria-hidden />Ver en la página</a> : null}
      </div>

      <div className="space-y-9">
        <div className="grid gap-x-8 gap-y-6 @3xl:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
          {isVideo ? <VideoSource value={form.video} id={videoId} error={errors.videoId} onChange={setVideo} onLength={(seconds) => { if (auto) patch({ minutes: String(Math.max(1, Math.round(seconds / 60))) }); }} />
            : <DocumentSource key={round} value={form.documentUrl} error={errors.documentUrl} onBusy={wait('pdf')} onChange={(documentUrl) => { patch({ documentUrl }); setAuto(true); setErrors({}); if (documentUrl !== form.documentUrl) setPages(0); }} onPages={setPages} onName={(name) => setForm((f) => (f.title.trim() ? f : { ...f, title: name }))} />}
          <div className="min-w-0 space-y-4">
            <Field label={isVideo ? 'Título del video' : 'Título de la guía'} error={errors.title}>{(p) => <Textarea {...p} rows={1} maxLength={160} value={form.title} onChange={(e) => patch({ title: e.target.value.replace(/\n/g, ' ') })} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} className="field-sizing-content min-h-0! resize-none! py-2! text-lg! leading-snug font-semibold" />}</Field>
            <Field label="Resumen" error={errors.summary}>{(p) => <Textarea {...p} rows={2} maxLength={1000} value={form.summary} onChange={(e) => patch({ summary: e.target.value })} placeholder="En una frase, para qué sirve" className="field-sizing-content min-h-16!" />}</Field>
            <Field label={isVideo ? 'Cuánto dura' : 'Tiempo de lectura'}>{(p) => <span className="flex items-center gap-2"><Input {...p} inputMode="numeric" maxLength={4} value={form.minutes} onChange={(e) => { setAuto(false); patch({ minutes: e.target.value.replace(/\D/g, '') }); }} className="tnum w-18! text-right" /><span className="text-muted">min{auto && form.minutes ? ', calculado solo' : ''}</span></span>}</Field>
          </div>
        </div>

        <section>
          <h2 className="text-base">Guía interactiva</h2>
          <p className="mt-0.5 mb-2 max-w-[70ch] text-muted">{isVideo ? 'Aparece debajo del video, para practicar lo que se vio. Opcional.' : 'En la página se ve esta en lugar del PDF y de la guía escrita. Los dos quedan guardados por si la quitas.'}</p>
          <Picker label="Guía interactiva" value={form.guide} options={GUIDE_OPTIONS} onChange={(guide) => { patch({ guide, ...(guide && !isVideo ? { minutes: GUIDE_MINUTES } : {}) }); if (guide && !isVideo) setAuto(false); setErrors((e) => without(e, { documentUrl: '' })); }} className="w-full max-w-md" />
        </section>
        <Written label={isVideo ? 'Notas del video' : 'Guía escrita'} hint={isVideo ? 'Se leen debajo del video. Opcional.' : form.guide ? 'Se guarda, pero no se ve mientras haya una guía interactiva.' : 'Sirve sola o junto al PDF.'} value={form.body} steps={!isVideo && !form.documentUrl.trim()} onChange={(body) => patch({ body, ...(errors.documentUrl ? { documentUrl: form.documentUrl } : {}) })} />
        {isVideo ? <Spoken key={round} value={form.transcript} error={errors.transcript} onChange={(transcript) => patch({ transcript })} onOpening={wait('subtítulos')} /> : null}
        <Materials key={`material-${round}`} onBusy={wait('material')} value={form.resources} error={errors.resources} onChange={(resources) => patch({ resources })} />
        {lesson ? <div className="border-t border-line pt-5"><Button variant="ghost" className="-ml-3 hover:text-bad" onClick={() => setDeleting(true)}><IconTrash size={16} aria-hidden />Eliminar {word}</Button></div> : null}
      </div>

      <div className="sticky bottom-0 z-20 mt-8 flex items-center gap-2 border-t border-line bg-sheet py-3 max-xl:-mx-5 max-xl:px-5 sm:max-xl:-mx-8 sm:max-xl:px-8">
        <p className="mr-auto" role="status">{dirty ? <span className="text-ink">Cambios sin guardar</span> : lesson ? <span className="text-muted">Todo guardado</span> : null}</p>
        {dirty && lesson ? <Button variant="ghost" onClick={() => { setForm(saved); setErrors({}); setAuto(false); setBusy({}); setRound(round + 1); }}>Descartar</Button> : null}
        <Button variant="primary" loading={save.isPending || opening} disabled={Boolean(lesson) && !dirty} title="Ctrl + Enter" onClick={() => submit()}>{lesson ? 'Guardar cambios' : `Agregar ${word}`}</Button>
      </div>
      <LeaveDialog to={leaving} busy={save.isPending || opening} name={saved.title || (isVideo ? 'Este video' : 'Esta guía')} onStay={() => setLeaving(undefined)} onDiscard={(to) => { setLeaving(undefined); setForm(saved); goOn(to); }} onSave={(to) => { setLeaving(undefined); submit(to); }} />
      <Confirm open={deleting} title={`¿Eliminar ${saved.title}?`} action="Eliminar" loading={remove.isPending} onClose={() => setDeleting(false)} onConfirm={() => remove.mutate(undefined)}>También se borra cuánta gente {isVideo ? 'lo vio' : 'la leyó'}. No se puede recuperar.</Confirm>
    </article>
  );
}

/** El video de verdad, para confirmar que es ese. De paso dice cuánto dura. */
function VideoSource({ value, id, error, onChange, onLength }: { value: string; id: string | null; error?: string; onChange: (value: string) => void; onLength: (seconds: number) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const { data, error: failed } = useQuery({ queryKey: ['video', id], queryFn: () => api<{ url: string }>(`/admin/media/videos/${id}`), enabled: Boolean(id), retry: false });
  const src = data && autoplay(data.url).replace(/([?&])autoplay=\w+&?/, '$1');
  usePlayback(frame, Boolean(id && src), { total: onLength });
  const wrong = value.trim() && !id ? 'No se reconoce el video. Pega el enlace de YouTube o de Bunny.' : undefined;
  return (
    <div className="min-w-0">
      <div className="relative grid aspect-video place-items-center overflow-hidden rounded-xl bg-night-up text-center text-mist">
        {id && src ? <iframe key={id} ref={frame} src={src} title="Así se ve el video" referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" className="absolute inset-0 size-full" />
          : <p className="max-w-[34ch] px-6 text-pretty">{id ? failed ? `Quedó enlazado, pero aquí no se puede mostrar: ${failed.message}` : 'Abriendo el video…' : 'Pega abajo el enlace y aquí aparece el video, con su título y su duración.'}</p>}
      </div>
      <Field label="Enlace del video" error={error ?? wrong} hint="De YouTube o de Bunny Stream." className="mt-3">
        {(p) => <span className="relative block"><IconLink size={16} aria-hidden className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" /><Input {...p} autoFocus={!value} value={value} placeholder="https://youtu.be/…" onFocus={(e) => e.target.select()} onChange={(e) => onChange(e.target.value)} className="pl-9!" /></span>}
      </Field>
    </div>
  );
}

const nameOf = (file: File) => { const text = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim(); return text.charAt(0).toUpperCase() + text.slice(1, 160); };

/** El PDF: se suelta o se elige, y sus primeras hojas quedan a la vista. */
function DocumentSource({ value, error, onBusy, onChange, onPages, onName }: { value: string; error?: string; onBusy: (busy: boolean) => void; onChange: (url: string) => void; onPages: (count: number) => void; onName: (name: string) => void }) {
  const file = useRef<HTMLInputElement>(null), alive = useAlive();
  const [problem, setProblem] = useState<string>();
  const [uploading, setUploading] = useState(false);
  const [over, setOver] = useState(false);
  const [link, setLink] = useState<string>();
  const upload = async (chosen?: File) => {
    if (!chosen || uploading) return;
    setUploading(true); onBusy(true); setProblem(undefined);
    const url = await uploadFile(chosen, 'Usa un PDF de máximo 10 MB').catch((cause: Error) => { setProblem(cause.message); });
    if (!alive.current) return;
    if (url) { onChange(url); onName(nameOf(chosen)); }
    setUploading(false); onBusy(false);
    if (file.current) file.current.value = '';
  };
  const useLink = () => { const url = HttpUrl.safeParse(link?.trim()); if (!url.success) return setProblem('Pega un enlace completo, que empiece por https://'); setProblem(undefined); setLink(undefined); onChange(url.data); };
  const drag = {
    onDragOver: (e: DragEvent) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); },
    onDrop: (e: DragEvent) => { e.preventDefault(); setOver(false); void upload(e.dataTransfer.files[0]); },
  };
  const note = problem ?? error;
  return (
    <div role="group" aria-label="PDF de la guía" className="min-w-0" {...drag}>
      <div className={cx('relative aspect-video overflow-hidden rounded-xl bg-ice transition-shadow duration-150', over && 'shadow-[0_0_0_3px_var(--color-brand)]')}>
        {value ? <Pages key={value} url={value} onPages={onPages} /> : (
          <button type="button" aria-invalid={error ? true : undefined} onClick={() => file.current?.click()} className="flex size-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-ink/25 px-6 text-center text-muted transition-colors duration-150 hover:border-brand hover:text-brand aria-invalid:border-bad">
            <IconFileUpload size={30} stroke={1.5} aria-hidden /><span className="font-medium text-ink">Suelta aquí el PDF</span><span className="text-xs">o haz clic para buscarlo. Máximo 10 MB.</span>
          </button>
        )}
        {uploading ? <div role="status" className="absolute inset-0 grid place-items-center bg-sheet/80 font-medium text-ink">Subiendo…</div> : null}
      </div>
      <div className="mt-2 flex items-center gap-1">
        <Button size="sm" variant="ghost" className="-ml-2 px-2!" disabled={uploading} onClick={() => file.current?.click()}><IconUpload size={16} aria-hidden />{value ? 'Cambiar PDF' : 'Subir PDF'}</Button>
        <Button size="sm" variant="ghost" className="px-2!" aria-expanded={link !== undefined} onClick={() => { setProblem(undefined); setLink(link === undefined ? value : undefined); }}><IconLink size={16} aria-hidden />Enlace</Button>
        {value ? <span className="ml-auto flex"><a href={value} target="_blank" rel="noopener" aria-label="Abrir el PDF" title="Abrir el PDF" className={buttonClass({ variant: 'ghost', size: 'icon' })}><IconExternalLink size={16} /></a><Button size="icon" variant="ghost" aria-label="Quitar el PDF" title="Quitar el PDF" onClick={() => onChange('')}><IconTrash size={16} /></Button></span> : null}
      </div>
      {link !== undefined ? <div className="mt-1 flex gap-2"><Input autoFocus aria-label="Enlace del PDF" type="url" placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); useLink(); } }} /><Button disabled={!link.trim()} onClick={useLink}>Usar</Button></div> : null}
      {note ? <p role="alert" className="mt-1.5 text-xs text-bad">{note}</p> : null}
      <input ref={file} type="file" hidden accept="application/pdf" aria-label="Archivo PDF" onChange={(e) => void upload(e.target.files?.[0])} />
    </div>
  );
}

function Pages({ url, onPages }: { url: string; onPages: (count: number) => void }) {
  const pdf = usePdf(url), count = typeof pdf === 'object' ? pdf.doc.numPages : 0, tell = useRef(onPages);
  useEffect(() => { tell.current = onPages; });
  useEffect(() => { if (count) tell.current(count); }, [count]);
  if (typeof pdf !== 'object') return <div className="grid size-full place-items-center px-6 text-center text-muted">{pdf === 'loading' ? 'Abriendo el PDF…' : <div><Sheets className="mx-auto h-24" /><p className="mt-2 max-w-[40ch] text-pretty">Aquí no se puede mostrar. Si el enlace es correcto, en la página se abrirá en otra pestaña. Subirlo directo permite leerlo sin salir del sitio.</p></div>}</div>;
  return (
    <div className="flex h-full gap-3 px-5 pt-5 @xl:gap-4 @xl:px-7 @xl:pt-7">
      {Array.from({ length: Math.min(3, count) }, (_, i) => <div key={i} className={cx('min-w-0 flex-1 self-start overflow-hidden rounded-md bg-white shadow-float', count === 1 && 'mx-auto max-w-[45%]')}><Leaf guide={pdf} number={i + 1} /></div>)}
      <p className="tnum absolute right-3 bottom-3 rounded-full bg-night/80 px-2.5 py-0.5 text-xs text-white">{plural(count, 'página', 'páginas')}</p>
    </div>
  );
}

/** El texto y cómo queda en la página. */
function Written({ label, hint, value, steps, onChange }: { label: string; hint: string; value: string; steps: boolean; onChange: (value: string) => void }) {
  const [preview, setPreview] = useState(false);
  const tab = (on: boolean, text: ReactNode) => <button type="button" aria-pressed={preview === on} onClick={() => setPreview(on)} className={cx('h-7 rounded-md px-2.5 font-medium transition-colors duration-150 pointer-coarse:h-10', preview === on ? 'bg-sheet text-ink shadow-button' : 'text-muted hover:text-ink')}>{text}</button>;
  return (
    <section>
      <div className="mb-2 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div><h2 className="text-base">{label}</h2><p className="mt-0.5 text-muted">{hint}</p></div>
        {value.trim() ? <div role="group" aria-label="Escribir o ver cómo queda" className="flex rounded-lg bg-ink/6 p-0.5">{tab(false, 'Escribir')}{tab(true, 'Así se lee')}</div> : null}
      </div>
      {preview && value.trim() ? <div className="rounded-xl border border-line p-5 text-base @xl:p-8">{steps ? <Steps text={value} /> : <Prose text={value} />}</div> : <>
        <Textarea aria-label={label} rows={6} maxLength={50_000} value={value} onChange={(e) => onChange(e.target.value)} className="field-sizing-content max-h-[60vh] min-h-36! leading-relaxed" />
        <p className="mt-1.5 text-xs text-muted">Un renglón en MAYÚSCULAS sale como título, y uno que empiece por guion, como lista.</p>
      </>}
    </section>
  );
}

/** Lo que se dice en el video: se escribe, se pega de YouTube o se trae de un archivo de subtítulos. */
function Spoken({ value, error, onChange, onOpening }: { value: string; error?: string; onChange: (value: string) => void; onOpening: (opening: boolean) => void }) {
  const file = useRef<HTMLInputElement>(null), turn = useRef(0);
  const [problem, setProblem] = useState<string>();
  useEffect(() => () => { turn.current++; }, []);
  const bring = async (chosen?: File) => {
    if (!chosen) return;
    file.current!.value = '';
    // Si mientras se abre alguien escribe o trae otro, vale lo último que hizo
    const mine = ++turn.current;
    onOpening(true);
    const lines = transcriptLines(await chosen.text().catch(() => ''));
    if (mine !== turn.current) return;
    onOpening(false);
    setProblem(lines.length ? undefined : 'Ese archivo no trae el tiempo de cada frase. Usa uno de subtítulos, .srt o .vtt.');
    if (lines.length) onChange(transcriptText(lines));
  };
  const note = problem ?? error;
  return (
    <section>
      <div className="mb-2 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div><h2 className="text-base">Transcripción</h2><p className="mt-0.5 text-muted">Aparece debajo del video mientras se ve. Opcional.</p></div>
        <Button size="sm" onClick={() => file.current?.click()}><IconUpload size={15} aria-hidden />Traer subtítulos</Button>
      </div>
      <Textarea aria-label="Transcripción" aria-invalid={error ? true : undefined} rows={6} maxLength={100_000} value={value} placeholder="0:22 Lo que se dice en ese momento" onChange={(e) => { turn.current++; onOpening(false); setProblem(undefined); onChange(e.target.value); }} className="tnum field-sizing-content max-h-[40vh] min-h-36! leading-relaxed" />
      {note ? <p role="alert" className="mt-1.5 text-xs text-bad">{note}</p> : <p className="mt-1.5 text-xs text-muted">Una frase por renglón, con su tiempo al comienzo. También puedes pegar la que muestra YouTube.</p>}
      <input ref={file} type="file" hidden accept=".srt,.vtt,.txt" aria-label="Archivo de subtítulos" onChange={(e) => void bring(e.target.files?.[0])} />
    </section>
  );
}

const MAX = 20;
function Materials({ value, error, onBusy, onChange }: { value: Form['resources']; error?: string; onBusy: (busy: boolean) => void; onChange: (value: Form['resources']) => void }) {
  const file = useRef<HTMLInputElement>(null), alive = useAlive();
  const [problem, setProblem] = useState<string>();
  const [uploading, setUploading] = useState(false);
  const latest = useRef(value);
  useEffect(() => { latest.current = value; });
  const upload = async (files: File[]) => {
    if (!files.length || uploading) return;
    setUploading(true); onBusy(true); setProblem(undefined);
    try {
      for (const f of files) {
        if (latest.current.length >= MAX) { setProblem(`Caben ${MAX} materiales en total`); break; }
        const url = await uploadFile(f, 'Usa PDF o imágenes de máximo 10 MB');
        if (!alive.current) return;
        onChange([...latest.current, { title: nameOf(f).replace(/\.\w{3,4}$/, ''), url }].slice(0, MAX));
      }
    } catch (cause) { setProblem((cause as Error).message); }
    if (!alive.current) return;
    setUploading(false); onBusy(false);
    if (file.current) file.current.value = '';
  };
  const set = (i: number, change: object) => onChange(value.map((r, n) => (n === i ? { ...r, ...change } : r)));
  return (
    <section>
      <h2 className="text-base">Material de apoyo</h2><p className="mt-0.5 text-muted">Plantillas, tablas o enlaces que la gente puede abrir o descargar.</p>
      {value.length ? <ul className="mt-3 border-b border-line">{value.map((r, i) => (
        <li key={i} className="grid grid-cols-[minmax(0,1fr)_2.25rem] items-center gap-x-2 gap-y-1.5 border-t border-line py-2 @xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_2.25rem]">
          <Input aria-label={`Nombre del material ${i + 1}`} aria-invalid={error && !r.title.trim() ? true : undefined} maxLength={120} placeholder="Nombre" value={r.title} onChange={(e) => set(i, { title: e.target.value })} />
          <Input aria-label={`Enlace del material ${i + 1}`} aria-invalid={error && !HttpUrl.safeParse(r.url).success ? true : undefined} type="url" placeholder="https://…" value={r.url} onChange={(e) => set(i, { url: e.target.value })} className="@max-xl:order-last @max-xl:col-span-2" />
          <Button variant="ghost" size="icon" aria-label={`Quitar material ${i + 1}`} title="Quitar" onClick={() => onChange(value.filter((_, n) => n !== i))}><IconX size={16} /></Button>
        </li>))}</ul> : null}
      {value.length < MAX ? <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" loading={uploading} onClick={() => file.current?.click()}>{uploading ? null : <IconUpload size={15} aria-hidden />}Subir archivo</Button><Button size="sm" onClick={() => onChange([...value, { title: '', url: '' }])}><IconPlus size={15} aria-hidden />Pegar enlace</Button></div> : null}
      {problem ?? error ? <p role="alert" className="mt-1.5 text-xs text-bad">{problem ?? error}</p> : null}
      <input ref={file} type="file" hidden multiple accept="application/pdf,image/jpeg,image/png,image/webp,image/avif" aria-label="Archivos de apoyo" onChange={(e) => void upload([...(e.target.files ?? [])])} />
    </section>
  );
}
