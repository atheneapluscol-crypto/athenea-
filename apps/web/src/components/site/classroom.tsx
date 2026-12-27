'use client';
import type { CourseCard, LessonCard, LessonContent } from '@athenea/contracts';
import { IconArrowRight, IconArrowUpRight, IconFileText, IconPlayerPlayFilled } from '@tabler/icons-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { duration, plain } from '@/lib/copy';
import { autoplay, courseMeta, lessonMeta, posterUrl } from '@/lib/training';
import { Photo, siteButton } from './parts';
import { Pdf } from './pdf';
import { Prose } from './prose';
import { Sheet } from './sheet';

type Content = LessonContent | 'loading' | 'error';

function Thumb({ lesson, className }: { lesson: LessonCard; className: string }) {
  const video = lesson.kind === 'video';
  return (
    <span className={`relative isolate grid aspect-video shrink-0 place-items-center overflow-hidden rounded-lg ${video ? 'tile-night bg-night-up' : 'bg-ice'} ${className}`}>
      {video ? <>{lesson.thumbUrl ? <span className="absolute inset-0 -z-1 opacity-75"><Photo src={lesson.thumbUrl} alt="" sizes="22rem" /></span> : null}<IconPlayerPlayFilled aria-hidden className="size-[22%] text-white drop-shadow-[0_1px_3px_rgb(0_0_0/0.6)]" /></> : <Sheet className="absolute top-[18%] w-[38%]" />}
    </span>
  );
}

function Lessons({ lessons, index, open, night = false }: { lessons: LessonCard[]; index: number; open: (i: number) => void; night?: boolean }) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => { const row = list.current?.children[index] as HTMLElement | undefined; if (row) list.current!.scrollTop = row.offsetTop - row.offsetHeight; }, [index]);
  return (
    <ol ref={list} className={`relative space-y-1 ${night ? '-mx-2 max-h-[17rem] overflow-y-auto [scrollbar-color:rgb(255_255_255/0.25)_transparent] [scrollbar-width:thin]' : '-mx-2'}`}>
      {lessons.map((l, i) => (
        <li key={l.id}>
          <button type="button" onClick={() => open(i)} aria-current={i === index ? 'step' : undefined} className={`flex w-full items-center gap-3.5 rounded-2xl p-2 text-left transition-colors duration-150 focus-visible:-outline-offset-2 ${night ? 'hover:bg-white/6 aria-[current=step]:bg-white/12' : 'hover:bg-ice aria-[current=step]:bg-brand-wash'}`}>
            <Thumb lesson={l} className="w-26" />
            <span className="min-w-0 flex-1"><span className={`line-clamp-2 leading-snug font-medium ${night ? 'text-white' : 'text-ink'}`}>{l.title}</span><span className={`tnum mt-0.5 block text-sm ${night ? 'text-mist' : 'text-muted'}`}>{lessonMeta(l)}</span></span>
          </button>
        </li>
      ))}
    </ol>
  );
}

/** Hasta que alguien le da reproducir solo hay una imagen: abre rápido y no se ven los controles de YouTube. */
function Video({ lesson, content, retry }: { lesson: LessonCard; content: Content; retry: () => void }) {
  const [playing, setPlaying] = useState(false);
  const [small, setSmall] = useState(false);
  const large = posterUrl(lesson.thumbUrl), poster = small ? lesson.thumbUrl : large;
  const url = typeof content === 'object' ? content.videoUrl : null;
  const box = 'relative isolate block aspect-video w-full overflow-hidden rounded-2xl bg-night-up ring-1 ring-white/12 lg:rounded-3xl';
  // YouTube responde una imagen diminuta cuando no guardó la portada grande
  const check = (img: HTMLImageElement | null) => { if (img?.complete && img.naturalWidth > 0 && img.naturalWidth < 200) setSmall(true); };

  if (content === 'error') return <div className={`${box} grid! place-content-center justify-items-center p-6 text-center text-white`}><p>No pudimos abrir este video.</p><button type="button" onClick={retry} className={siteButton('white', 'mt-4')}>Intentar de nuevo</button></div>;
  if (url && (playing || !poster)) return <iframe src={playing ? autoplay(url) : url} title={lesson.title} referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" className={box} />;
  return (
    <button type="button" onClick={() => setPlaying(true)} aria-label={`Ver el video ${lesson.title}`} aria-busy={playing} className={`${box} poster group cursor-pointer`}>
      {poster ? <img key={poster} ref={check} src={poster} alt="" onLoad={(e) => check(e.currentTarget)} onError={() => setSmall(true)} fetchPriority="high" className="absolute inset-0 -z-1 size-full object-cover" /> : null}
      <span className="absolute bottom-4 left-4 inline-flex h-13 items-center gap-2.5 rounded-full bg-cyan pr-6 pl-5 text-base font-medium text-night transition-colors duration-200 group-hover:bg-white sm:bottom-6 sm:left-6 sm:h-14 sm:text-lg"><IconPlayerPlayFilled size={20} aria-hidden />{playing ? 'Abriendo…' : 'Ver el video'}</span>
      {lesson.durationSeconds > 0 ? <span className="tnum absolute right-4 bottom-4 rounded-full bg-night/75 px-3 py-1 text-sm text-white sm:right-6 sm:bottom-6">{duration(lesson.durationSeconds)}</span> : null}
    </button>
  );
}

const Row = ({ href, title, detail }: { href: string; title: string; detail: string }) => (
  <Link href={href} className="group flex items-center justify-between gap-5 rounded-2xl border border-line p-5 transition-colors duration-200 hover:border-line-strong hover:bg-ice">
    <span><span className="block font-display text-lg leading-snug font-medium tracking-[-0.015em] text-balance text-ink">{title}</span><span className="tnum mt-1 block text-sm text-muted">{detail}</span></span><IconArrowRight size={21} aria-hidden className="shrink-0 text-brand" />
  </Link>
);

/**
 * Una capacitación por dentro. El video va sobre la noche, con la lista al lado; la guía es una hoja que sale
 * de ella y se lee ahí mismo. El enlace del video vence: por eso el contenido se pide al abrir cada pieza.
 * La dirección lleva la pieza, para poder compartirla.
 */
export function Classroom({ course, after }: { course: CourseCard; after: CourseCard | null }) {
  const { lessons } = course;
  const [index, setIndex] = useState<number>();
  const [content, setContent] = useState<Content>('loading');
  const [attempt, setAttempt] = useState(0);
  const top = useRef<HTMLDivElement>(null), heading = useRef<HTMLHeadingElement>(null);
  const at = index ?? 0, lesson = lessons[at]!, next = lessons[at + 1], video = lesson.kind === 'video';

  useEffect(() => { setIndex(Math.max(0, lessons.findIndex((l) => l.id === window.location.hash.slice(1)))); }, [lessons]);
  useEffect(() => {
    if (index === undefined) return;
    let current = true;
    setContent('loading');
    api<LessonContent>(`/training/lessons/${lesson.id}`).then((c) => { if (current) setContent(c); }, () => { if (current) setContent('error'); });
    return () => { current = false; };
  }, [index, lesson.id, attempt]);

  const open = (i: number) => {
    setIndex(i); setContent('loading');
    window.history.replaceState(null, '', `#${lessons[i]!.id}`);
    if (top.current!.getBoundingClientRect().top < 0) top.current!.scrollIntoView({ block: 'start' });
    heading.current?.focus({ preventScroll: true });
  };
  const retry = () => setAttempt((n) => n + 1);
  const ready = typeof content === 'object' ? content : null;

  return (
    <div ref={top} className={`aula scroll-mt-16 ${video ? 'aula-video' : 'aula-guide'}`}>
      <div aria-hidden className="aula-night tile-night bg-night" />
      <nav aria-label="Ruta" className="aula-trail pt-5 text-sm text-mist md:pt-8"><Link href="/capacitaciones" className="hover:text-white hover:underline">Capacitaciones</Link></nav>
      <div className="aula-side text-white">
        <h1 className="font-display text-[clamp(1.625rem,1.4rem+0.8vw,2rem)] leading-[1.1] font-medium tracking-[-0.025em] text-balance text-white">{course.title}</h1>
        {course.description ? <p className="mt-2.5 line-clamp-3 text-pretty text-mist max-lg:hidden">{plain(course.description)}</p> : null}
        <p className="tnum mt-2.5 text-sm text-mist">{courseMeta(lessons)}</p>
        <div className="mt-5 max-lg:hidden"><Lessons lessons={lessons} index={at} open={open} night /></div>
      </div>
      {video ? <div className="aula-media"><Video key={`${lesson.id}-${attempt}`} lesson={lesson} content={content} retry={retry} /></div> : null}

      <article className="aula-text" aria-busy={content === 'loading'}>
        <h2 ref={heading} tabIndex={-1} className="font-display text-[clamp(1.625rem,1.3rem+1.3vw,2.375rem)] leading-[1.12] font-medium tracking-[-0.025em] text-balance outline-none">{lesson.title}</h2>
        {lesson.summary ? <p className="mt-3 max-w-[60ch] text-lg leading-relaxed text-pretty text-muted">{plain(lesson.summary)}</p> : null}
        {!video ? <p className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line pb-5 text-sm text-muted"><span className="tnum inline-flex items-center gap-2"><IconFileText size={19} aria-hidden className="text-brand" />{lessonMeta(lesson)}{lesson.durationSeconds > 0 ? ' de lectura' : ''}</span>{ready?.documentUrl ? <a href={ready.documentUrl} target="_blank" rel="noopener" className="inline-flex items-center gap-1 py-1 font-medium text-brand underline-offset-3 hover:underline">Abrir el PDF aparte<IconArrowUpRight size={16} aria-hidden /></a> : null}</p> : null}
        {ready?.body ? <Prose text={ready.body} className="mt-8" /> : null}
        {!video && ready?.documentUrl ? <div className="mt-7"><Pdf key={ready.documentUrl} url={ready.documentUrl} /></div> : null}
        {video && ready?.documentUrl ? <a href={ready.documentUrl} target="_blank" rel="noopener" className={siteButton('outline', 'mt-7')}><IconFileText size={20} aria-hidden />Abrir la guía en PDF</a> : null}
        {!video && content === 'loading' ? <div role="status" aria-label="Abriendo la guía" className="mt-8 animate-pulse space-y-3.5">{['w-1/3', 'w-full', 'w-11/12', 'w-4/5', 'w-full', 'w-2/3'].map((w, i) => <span key={i} className={`block h-4 rounded bg-ice ${w}`} />)}</div> : null}
        {!video && content === 'error' ? <div className="mt-8 rounded-2xl bg-ice p-6 text-center"><p className="text-ink">No pudimos abrir esta guía.</p><button type="button" onClick={retry} className={siteButton('ink', 'mt-4')}>Intentar de nuevo</button></div> : null}
      </article>

      <aside className="aula-next" aria-label="Qué sigue">
        {ready?.resources.length ? <div className="mb-8"><h3 className="font-medium">Material de apoyo</h3><ul className="mt-2 border-b border-line">{ready.resources.map((r) => <li key={r.url} className="border-t border-line"><a href={r.url} target="_blank" rel="noopener" className="flex items-center justify-between gap-4 py-3 text-ink hover:text-brand">{r.title}<IconArrowUpRight size={18} aria-hidden className="shrink-0 text-brand" /></a></li>)}</ul></div> : null}
        <h3 className="mb-3 font-medium">{next ? 'Sigue con' : after ? 'Siguiente capacitación' : 'Más para aprender'}</h3>
        {next ? (
          <button type="button" onClick={() => open(at + 1)} className="group flex w-full items-center gap-4 rounded-2xl border border-line p-2.5 text-left transition-colors duration-200 hover:border-line-strong hover:bg-ice">
            <Thumb lesson={next} className="w-32" /><span className="min-w-0 flex-1"><span className="line-clamp-2 leading-snug font-medium text-ink">{next.title}</span><span className="tnum mt-0.5 block text-sm text-muted">{lessonMeta(next)}</span></span><IconArrowRight size={21} aria-hidden className="mr-2 shrink-0 text-brand" />
          </button>
        ) : after ? <Row href={`/capacitaciones/${after.slug}`} title={after.title} detail={courseMeta(after.lessons)} /> : <Row href="/capacitaciones" title="Ver todas las capacitaciones" detail="Videos y guías" />}
      </aside>

      {lessons.length > 1 ? <div className="aula-list lg:hidden"><h3 className="mb-3 font-medium">En esta capacitación</h3><Lessons lessons={lessons} index={at} open={open} /></div> : null}
    </div>
  );
}
