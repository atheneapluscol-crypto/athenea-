'use client';
import type { LessonCard, LessonContent } from '@athenea/contracts';
import { IconArrowRight, IconArrowUpRight, IconFileText, IconPlayerPlayFilled } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { duration } from '@/lib/copy';
import { Sheet } from './library';
import { siteButton } from './parts';
import { Prose } from './prose';

/** Guía en PDF. Los celulares no muestran un PDF dentro de la página: ahí se abre aparte. */
function Document({ url, title }: { url: string; title: string }) {
  return (
    <div className="overflow-hidden rounded-2xl bg-ice">
      <iframe src={`${url}#view=FitH`} title={title} loading="lazy" className="hidden h-[min(80vh,54rem)] w-full lg:block" />
      <div className="relative flex min-h-56 flex-col justify-end overflow-hidden p-6 lg:min-h-0 lg:flex-row lg:items-center lg:justify-between lg:p-4 lg:pl-6">
        <Sheet className="absolute top-8 right-6 w-32 drop-shadow-[0_10px_18px_rgb(12_48_104/0.18)] lg:hidden" />
        <p className="max-w-[16ch] font-medium text-ink lg:max-w-none">Guía en PDF</p>
        <a href={url} target="_blank" rel="noopener" className={siteButton('ink', 'mt-4 self-start lg:mt-0 lg:h-11!')}>Abrir la guía<IconArrowUpRight size={19} aria-hidden /></a>
      </div>
    </div>
  );
}

/** El enlace del video vence: por eso cada lección se pide al abrirla. La dirección lleva la lección, para poder compartirla. */
export function Player({ lessons }: { lessons: LessonCard[] }) {
  const [index, setIndex] = useState<number>();
  const [content, setContent] = useState<LessonContent | 'loading' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const lesson = lessons[index ?? 0]!;

  useEffect(() => { setIndex(Math.max(0, lessons.findIndex((l) => l.id === window.location.hash.slice(1)))); }, [lessons]);
  useEffect(() => {
    if (index === undefined) return;
    let current = true;
    setContent('loading');
    api<LessonContent>(`/training/lessons/${lesson.id}`).then((c) => { if (current) setContent(c); }, () => { if (current) setContent('error'); });
    return () => { current = false; };
  }, [index, lesson.id, attempt]);
  const open = (i: number) => { setIndex(i); window.history.replaceState(null, '', `#${lessons[i]!.id}`); top.current?.scrollIntoView({ block: 'start' }); };
  const next = lessons[(index ?? 0) + 1];

  return (
    <div ref={top} className="grid scroll-mt-20 items-start gap-x-14 gap-y-12 lg:grid-cols-[1.9fr_1fr]">
      <article aria-busy={content === 'loading'}>
        {content === 'loading' ? <div className="aspect-video animate-pulse rounded-2xl bg-ice" /> : content === 'error' ? (
          <div className="grid aspect-video place-content-center justify-items-center rounded-2xl bg-ice p-6 text-center"><p className="text-ink">No pudimos abrir {lesson.kind === 'video' ? 'este video' : 'esta guía'}.</p><button type="button" onClick={() => setAttempt((n) => n + 1)} className={siteButton('ink', 'mt-4')}>Intentar de nuevo</button></div>
        ) : content.videoUrl ? <iframe key={lesson.id} src={content.videoUrl} title={lesson.title} referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" className="aspect-video w-full rounded-2xl bg-night" /> : content.documentUrl ? <Document url={content.documentUrl} title={lesson.title} /> : null}
        <h2 className="mt-8 font-display text-2xl leading-tight font-medium tracking-[-0.02em] text-balance first:mt-0 md:text-3xl">{lesson.title}</h2>
        {lesson.summary ? <p className="mt-3 max-w-[62ch] text-pretty text-muted">{lesson.summary}</p> : null}
        {typeof content === 'object' ? (
          <>
            {content.body ? <Prose text={content.body} className="mt-6" /> : null}
            {content.videoUrl && content.documentUrl ? <a href={content.documentUrl} target="_blank" rel="noopener" className={siteButton('outline', 'mt-7')}><IconFileText size={20} aria-hidden />Abrir la guía en PDF</a> : null}
            {content.resources.length ? <><h3 className="mt-8 font-medium">Material de apoyo</h3><ul className="mt-2">{content.resources.map((r) => <li key={r.url}><a href={r.url} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 py-1.5 text-brand underline-offset-3 hover:underline">{r.title}<IconArrowUpRight size={17} aria-hidden /></a></li>)}</ul></> : null}
          </>
        ) : null}
        {next ? <button type="button" onClick={() => open((index ?? 0) + 1)} className={siteButton('ink', 'mt-10')}>{next.kind === 'video' ? 'Siguiente video' : 'Siguiente guía'}<IconArrowRight size={19} aria-hidden /></button> : null}
      </article>
      <ol className="overflow-hidden rounded-2xl border border-line lg:sticky lg:top-24" aria-label="Videos y guías">
        {lessons.map((l, i) => (
          <li key={l.id} className="border-t border-line first:border-0">
            <button type="button" onClick={() => open(i)} aria-current={i === index ? 'step' : undefined} className="group flex w-full items-start gap-3.5 px-4 py-4 text-left text-text transition-colors duration-150 hover:bg-ice focus-visible:-outline-offset-2 aria-[current=step]:bg-brand-wash aria-[current=step]:text-ink">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ice text-brand group-aria-[current=step]:bg-brand group-aria-[current=step]:text-white">{l.kind === 'video' ? <IconPlayerPlayFilled size={15} aria-hidden /> : <IconFileText size={18} aria-hidden />}</span>
              <span className="min-w-0 flex-1"><span className="block leading-snug font-medium">{l.title}</span><span className="tnum mt-0.5 block text-sm text-muted">{[l.kind === 'video' ? 'Video' : l.hasDocument ? 'Guía en PDF' : 'Guía', l.durationSeconds > 0 && duration(l.durationSeconds)].filter(Boolean).join(', ')}</span></span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
