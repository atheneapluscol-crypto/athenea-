'use client';
import { IconArrowRight, IconArrowUpRight } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { duration } from '@/lib/copy';
import type { CourseDetail } from '@/lib/public-api';
import type { Lesson } from '@/lib/types';
import { OwnerText, siteButton } from './parts';

type Content = Pick<Lesson, 'body' | 'resources'> & { videoUrl: string | null };

/** El enlace del video vence: por eso cada lección se pide al abrirla. */
export function Player({ lessons }: { lessons: CourseDetail['lessons'] }) {
  const [index, setIndex] = useState(0);
  const [content, setContent] = useState<Content | 'loading' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const lesson = lessons[index]!;

  useEffect(() => {
    let current = true;
    setContent('loading');
    api<Content>(`/training/lessons/${lesson.id}`).then((c) => { if (current) setContent(c); }, () => { if (current) setContent('error'); });
    return () => { current = false; };
  }, [lesson.id, attempt]);
  const open = (i: number) => { setIndex(i); top.current?.scrollIntoView({ block: 'start' }); };

  return (
    <div ref={top} className="grid scroll-mt-20 items-start gap-x-14 gap-y-12 lg:grid-cols-[1.9fr_1fr]">
      <article aria-busy={content === 'loading'}>
        {content === 'loading' ? <div className="aspect-video animate-pulse rounded-2xl bg-ice" /> : content === 'error' ? (
          <div className="grid aspect-video place-content-center justify-items-center rounded-2xl bg-ice p-6 text-center"><p className="text-ink">No pudimos abrir esta lección.</p><button type="button" onClick={() => setAttempt((n) => n + 1)} className={siteButton('ink', 'mt-4')}>Intentar de nuevo</button></div>
        ) : content.videoUrl ? <iframe key={lesson.id} src={content.videoUrl} title={lesson.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen className="aspect-video w-full rounded-2xl bg-night" /> : null}
        <h2 className="mt-8 font-display text-2xl leading-tight font-medium tracking-[-0.02em] text-balance first:mt-0 md:text-3xl">{lesson.title}</h2>
        {lesson.summary ? <p className="mt-3 max-w-[62ch] text-pretty text-muted">{lesson.summary}</p> : null}
        {typeof content === 'object' ? (
          <>
            {content.body ? <OwnerText text={content.body} className="mt-6" /> : null}
            {content.resources.length ? <><h3 className="mt-8 font-medium">Material de apoyo</h3><ul className="mt-2">{content.resources.map((r) => <li key={r.url}><a href={r.url} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 py-1.5 text-brand underline-offset-3 hover:underline">{r.title}<IconArrowUpRight size={17} aria-hidden /></a></li>)}</ul></> : null}
          </>
        ) : null}
        {index < lessons.length - 1 ? <button type="button" onClick={() => open(index + 1)} className={siteButton('ink', 'mt-10')}>Siguiente lección<IconArrowRight size={19} aria-hidden /></button> : null}
      </article>
      <ol className="overflow-hidden rounded-2xl border border-line lg:sticky lg:top-24" aria-label="Lecciones">
        {lessons.map((l, i) => (
          <li key={l.id} className="border-t border-line first:border-0">
            <button type="button" onClick={() => open(i)} aria-current={i === index ? 'step' : undefined} className="flex w-full items-baseline gap-3 px-4 py-4 text-left text-text transition-colors duration-150 hover:bg-ice focus-visible:-outline-offset-2 aria-[current=step]:bg-brand-wash aria-[current=step]:text-ink">
              <span className="tnum w-5 shrink-0 text-muted">{i + 1}</span><span className="flex-1 leading-snug font-medium">{l.title}</span>{l.durationSeconds ? <span className="tnum shrink-0 text-sm text-muted">{duration(l.durationSeconds)}</span> : null}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
