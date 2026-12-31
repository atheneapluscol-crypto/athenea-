'use client';
import type { CourseCard, CourseDetail, LessonCard, LessonContent, TranscriptLine } from '@athenea/contracts';
import { IconBook, IconPlayerPlayFilled } from '@tabler/icons-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { plain } from '@/lib/copy';
import { startAt } from '@/lib/guide';
import { morph } from '@/lib/morph';
import { mark, pass, ready, useKept, useMember, usePlayback } from '@/lib/progress';
import { autoplay, lessonMeta, lessonPath, posterUrl } from '@/lib/training';
import { Glyph } from './glyphs';
import { Arrow, siteButton, Wrap } from './parts';
import { Fan, leftAt, Reader, usePdf } from './pdf';
import { Play, Screen, Sheets } from './pieces';
import { Stage } from './stage';
import { goToSurvey } from './survey';
import { Transcript } from './transcript';

/** En la capacitación inicial cada pieza lleva a la siguiente, y la última al registro, o a las demás si ya lo hizo. Las otras no empujan a nadie. */
const afterIn = (course: CourseCard, lesson: LessonCard, member: boolean | null) => {
  if (!course.initial) return null;
  const next = course.lessons[course.lessons.findIndex((l) => l.id === lesson.id) + 1];
  return next ? { href: lessonPath(course, next), title: next.title } : member ? { href: '/capacitaciones', title: 'Las demás capacitaciones' } : { href: '/unirme#datos', title: 'Dos preguntas y tus datos' };
};

/** Siempre a la vista, aunque el video no avise que terminó: nadie se queda sin cómo seguir. En una guía escrita, seguir es haberla leído. */
export function NextStep({ course, lesson }: { course: CourseCard; lesson: LessonCard }) {
  const member = useMember(), { href, title } = afterIn(course, lesson, member)!, last = course.lessons.at(-1)?.id === lesson.id;
  return (
    <Wrap className="py-12 md:py-16">
      <section aria-label="Lo que sigue" className="flex flex-wrap items-center justify-between gap-x-12 gap-y-6 rounded-3xl bg-ice p-6 md:p-10">
        <div><p>Lo que sigue</p><h2 className="mt-1 max-w-[26ch] font-display text-part text-balance text-ink">{title}</h2></div>
        <Link href={href} onClick={() => (lesson.kind === 'guide' && !lesson.hasDocument ? mark(lesson.id, true) : pass(lesson.id))} className={siteButton('ink', 'group')}>Continuar<Arrow /></Link>
        {/* Quien se la mostró a alguien más vuelve de aquí a la hoja */}
        {member && last ? <p className="w-full border-t border-line pt-5">¿Se la mostraste a alguien más? <Link href="/unirme#datos" className="font-medium text-brand hover:text-ink hover:underline">Regístralo aquí</Link></p> : null}
      </section>
    </Wrap>
  );
}

export const useAbout = (course: CourseCard, lesson: LessonCard) => ({ trail: !useMember() && course.initial ? [{ href: '/unirme', label: 'Únete a ATHENEA+' }] : [{ href: '/capacitaciones', label: 'Capacitaciones' }, { href: `/capacitaciones/${course.slug}`, label: course.title }], title: lesson.title, text: lesson.summary ? plain(lesson.summary) : null });

/**
 * Hasta que alguien le da reproducir solo hay una imagen: abre rápido y no se ven los controles de YouTube.
 * El enlace del video vence; por eso se pide al abrir la página y no viene escrito en ella.
 */
export function VideoLesson({ course, lesson }: { course: CourseCard; lesson: LessonCard }) {
  const router = useRouter(), after = afterIn(course, lesson, useMember())?.href;
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [small, setSmall] = useState(false);
  // Lo que se dice, y por qué segundo va. Mientras se publica una versión puede contestar la anterior, que no la trae
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const [at, setAt] = useState(-1);
  const box = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null);
  // El reproductor avisa unas cuatro veces por segundo: el margen evita que la frase llegue tarde
  const sound = (seconds: number) => setAt(Math.floor(seconds + 0.3));
  const go = usePlayback(frame, playing && Boolean(url), { watched: () => mark(lesson.id, true), ended: after ? () => router.push(after) : goToSurvey, at: sound });
  useEffect(() => { if (playing && after) router.prefetch(after); }, [playing, after, router]);
  const poster = small ? lesson.thumbUrl : posterUrl(lesson.thumbUrl);
  useEffect(() => {
    let current = true;
    api<LessonContent>(`/training/lessons/${lesson.id}`).then((c) => { if (current) { setUrl(c.videoUrl); setLines(c.transcript ?? []); setFailed(!c.videoUrl); } }, () => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [lesson.id, attempt]);
  // YouTube responde una imagen diminuta cuando no guardó la portada grande
  const check = (img: HTMLImageElement | null) => { if (img?.complete && img.naturalWidth > 0 && img.naturalWidth < 200) setSmall(true); };
  const play = () => { mark(lesson.id); morph(() => setPlaying(true)); };
  // Lo tocaron antes de que la página despertara (`EARLY`), o vienen de una guía a ver un momento: se le pide apenas el reproductor abre
  const from = useRef(0);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- solo al despertar
  useEffect(() => { from.current = startAt(location.hash); if (from.current || document.querySelector('[data-play="tocado"]')) play(); }, []);
  useEffect(() => { if (playing && url && from.current) { sound(from.current); go(from.current); from.current = 0; } }, [playing, url, go]);
  const wrong = playing && failed, read = playing && Boolean(url) && lines.length > 0;
  // Con transcripción el video sube hasta arriba: así caben los dos en la pantalla. De una vez, dentro del cambio de pantalla: deslizándose,
  // el navegador a veces lo dejaba a medias cuando la lista también se movía
  useLayoutEffect(() => { if (playing) box.current?.scrollIntoView({ block: read ? 'start' : 'nearest', behavior: 'instant' }); }, [playing, read]);
  return (
    <Stage {...useAbout(course, lesson)} meta={lessonMeta(lesson)} wide={playing} action={playing ? null : <button type="button" data-play="" onClick={play} className={siteButton('cyan', 'group mt-7 max-lg:hidden')}><IconPlayerPlayFilled size={20} aria-hidden />Ver el video</button>}>
      <div ref={box} className="stage-video">
        {playing && url ? <iframe ref={frame} src={autoplay(url)} title={lesson.title} referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" className="block aspect-video w-full bg-night-up" /> : (
          <div data-play={playing ? undefined : ''} onClick={playing ? undefined : play} className={playing ? '' : 'group cursor-pointer'}>
            <Screen>
              {wrong ? <span role="alert" className="absolute inset-0 grid place-content-center justify-items-center p-6 text-center"><span>No pudimos abrir este video.</span><button type="button" onClick={() => { setFailed(false); setAttempt(attempt + 1); }} className={siteButton('white', 'mt-4')}>Intentar de nuevo</button></span> : (
                <>
                  {poster ? <img key={poster} ref={check} src={poster} alt="" onLoad={(e) => check(e.currentTarget)} onError={() => setSmall(true)} fetchPriority="high" className="absolute inset-0 -z-1 size-full object-cover" /> : <Glyph piece="screen" className="absolute inset-[12%] -z-1 size-[76%]" />}
                  {playing ? <span role="status" className="absolute inset-0 grid place-items-center bg-night/60">Abriendo el video…</span> : poster ? <Play className="absolute top-1/2 left-1/2 h-[26%] -translate-x-[45%] -translate-y-1/2 transition-transform duration-500 ease-out group-hover:scale-110" /> : null}
                  {/* En celular no hay botón aparte: toda la imagen lo es */}
                  {playing ? null : <button type="button" aria-label="Ver el video" className="absolute inset-0 lg:hidden" />}
                </>
              )}
            </Screen>
          </div>
        )}
      </div>
      {read ? <Transcript lines={lines} at={at} onSeek={(to) => { sound(to); go(to); }} /> : null}
    </Stage>
  );
}

/** Una guía en PDF: sus hojas a la vista, y se lee a pantalla completa sin salir del sitio. */
export function PdfLesson({ course, lesson, url, next }: { course: CourseDetail; lesson: LessonCard; url: string; next: LessonCard | null }) {
  const pdf = usePdf(url);
  // La hoja en la que se abre; 0 es cerrada. Quien salió por un botón de la guía y vuelve atrás la encuentra donde iba
  const [wanted, setWanted] = useState(0);
  useEffect(() => setWanted(leftAt()), []);
  const front = useRef<HTMLDivElement>(null), seed = useRef<HTMLCanvasElement>(null);
  const guide = typeof pdf === 'object' ? pdf : null, blocked = pdf === 'blocked';
  const end = useCallback(() => mark(lesson.id, true), [lesson.id]);
  const asks = ready(course, useKept()), member = useMember();
  const read = (e: { preventDefault: () => void }) => {
    // Si se abre en otra pestaña no hay cómo saber hasta dónde leyó: se da por leída
    mark(lesson.id, blocked);
    if (blocked) return;
    e.preventDefault();
    seed.current = front.current?.querySelector('canvas') ?? null;
    morph(() => setWanted(1));
  };
  const close = () => { history.replaceState(null, '', location.pathname); morph(() => setWanted(0)); };
  const reading = wanted ? guide : null;
  const pages = guide && guide.doc.numPages > 1 ? `, ${guide.doc.numPages} páginas` : '';
  return (
    <>
      <Stage {...useAbout(course, lesson)} meta={`${lessonMeta(lesson)}${lesson.durationSeconds > 0 ? ' de lectura' : ''}${pages}`} action={<a href={url} target="_blank" rel="noopener" onClick={read} aria-busy={wanted > 0 && !guide && !blocked} className={siteButton('cyan', 'group mt-7')}>{blocked ? <>Abrir la guía<Arrow out /></> : <><IconBook size={20} aria-hidden />{wanted && !guide ? 'Abriendo…' : 'Leer la guía'}</>}</a>}>
        {blocked ? <Sheets className="stage-sheets" /> : <a href={url} target="_blank" rel="noopener" tabIndex={-1} aria-hidden onClick={read} className={`fan-stage ${reading ? '' : 'fan-idle'}`}><Fan guide={guide} front={front} /></a>}
      </Stage>
      {reading ? (
        <Reader guide={reading} title={lesson.title} start={wanted} seed={seed} onEnd={end} onClose={close}>
          {next ? <><p className="max-w-[24ch] font-display text-piece text-balance">Sigue con “{next.title}”</p><Link href={lessonPath(course, next)} className={siteButton('cyan', 'group')}>Continuar<Arrow /></Link></>
            : course.initial ? <><p className="max-w-[24ch] font-display text-piece text-balance">Terminaste la capacitación</p><Link href={afterIn(course, lesson, member)!.href} className={siteButton('cyan', 'group')}>Continuar<Arrow /></Link></>
            : asks ? <><p className="max-w-[24ch] font-display text-piece text-balance">Terminaste. ¿Cómo te fue?</p><button type="button" onClick={() => { close(); goToSurvey(); }} className={siteButton('cyan', 'group')}>Responder la encuesta<Arrow /></button></> : null}
        </Reader>
      ) : null}
    </>
  );
}

/** Una guía escrita en el panel: el texto va enseguida, en la misma página. */
export const TextLesson = ({ course, lesson }: { course: CourseCard; lesson: LessonCard }) => (
  <Stage {...useAbout(course, lesson)} meta={`${lessonMeta(lesson)}${lesson.durationSeconds > 0 ? ' de lectura' : ''}`}><Sheets className="stage-sheets" /></Stage>
);

/** Va al final del texto: llegar hasta aquí es haberlo leído. Abrirlo y salir enseguida no cuenta. */
export function ReadMark({ lesson }: { lesson: string }) {
  const node = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let settled = false, here = false;
    const tell = () => { if (settled) mark(lesson, here); };
    const timer = setTimeout(() => { settled = true; tell(); }, 5000);
    const watch = new IntersectionObserver(([entry]) => { here ||= entry!.isIntersecting; if (here) tell(); });
    watch.observe(node.current!);
    return () => { clearTimeout(timer); watch.disconnect(); };
  }, [lesson]);
  return <span ref={node} aria-hidden className="block h-px" />;
}
