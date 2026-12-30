'use client';
import type { CourseDetail, LessonCard } from '@athenea/contracts';
import { IconArrowLeft, IconDownload, IconPlayerPlay, IconX } from '@tabler/icons-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Guide } from '@/guides';
import { plain } from '@/lib/copy';
import { stepAt } from '@/lib/guide';
import { mark, ready, useKept } from '@/lib/progress';
import { lessonMeta, lessonPath } from '@/lib/training';
import type { Piece } from '../../../figures/figures';
import { Glyph } from './glyphs';
import { StepBody } from './guide-steps';
import { useAbout } from './lesson';
import { Arrow, siteButton, Wrap } from './parts';
import { Stage } from './stage';
import { goToSurvey } from './survey';

const ROUND = 'grid size-12 shrink-0 place-items-center rounded-full text-white transition-colors duration-200 hover:bg-white/12';

/**
 * Una guía que se usa: una cosa por paso, y algo que hacer en cada uno. La dirección guarda el paso (`#paso-2`): quien sale
 * por un botón y vuelve atrás lo encuentra donde iba. `under`: va debajo de un video, y entonces lo que sigue ya lo dice la página.
 */
export function GuideLesson({ course, lesson, name, guide, links, next = null, under = false }: { course: CourseDetail; lesson: LessonCard; name: string; guide: Guide; links: (string | null)[]; next?: LessonCard | null; under?: boolean }) {
  const { steps, end } = guide, last = steps.length + 1;
  const [at, setAt] = useState(0), box = useRef<HTMLDivElement>(null), title = useRef<HTMLHeadingElement>(null), begin = useRef<HTMLButtonElement>(null), moved = useRef(false);
  const about = useAbout(course, lesson), asks = ready(course, useKept());
  useEffect(() => { const from = stepAt(location.hash, guide); if (from) { moved.current = true; setAt(from); } }, [guide]);
  useEffect(() => {
    if (!moved.current) return;
    // Cada paso empieza arriba. En computador casi siempre ya se ve entero, y no se mueve nada
    const node = box.current;
    if (node && (node.getBoundingClientRect().top < 0 || under)) node.scrollIntoView({ block: 'start', behavior: 'instant' });
    (title.current ?? begin.current)?.focus({ preventScroll: Boolean(node) });
    if (!under && at) mark(lesson.id, at === last);
  }, [at, last, lesson.id, under]);
  const go = (n: number) => { moved.current = true; history.replaceState(history.state, '', n ? `#paso-${n}` : location.pathname); setAt(n); };

  const count = `${steps.length} pasos`, start = <button ref={begin} type="button" onClick={() => go(1)} className={siteButton('cyan', 'group mt-7')}>Empezar<Arrow /></button>;
  const figure = <Glyph piece={guide.figure as Piece} eager={!under} className="stage-glyph" />;
  if (!at) return under ? (
    <Wrap className="pt-12 md:pt-16">
      <section aria-label={guide.title} className="tile-night flex flex-wrap items-center justify-between gap-x-12 gap-y-8 overflow-hidden rounded-3xl bg-night p-6 text-white md:p-12">
        <div className="max-w-xl"><h2 className="font-display text-part text-balance text-white">{guide.title}</h2><p className="mt-4 max-w-[40ch] text-lead text-pretty text-mist">{guide.text}</p>{start}</div>
        <Glyph piece={guide.figure as Piece} className="w-44 max-sm:hidden md:w-60" />
      </section>
    </Wrap>
  ) : <Stage {...about} text={plain(guide.text)} meta={`${lessonMeta(lesson)}, ${count}`} action={start}>{figure}</Stage>;

  const step = steps[at - 1], link = links[at - 1], Name = under ? 'h2' : 'h1', Title = under ? 'h3' : 'h2';
  return (
    <div ref={box} className="guide tile-night scene bg-night text-white">
      <Wrap className="relative flex flex-col pt-3 pb-4 md:pt-6 lg:pb-14">
        <div className="flex items-center gap-4">
          <Name className="mr-auto min-w-0 truncate text-mist">{under ? guide.title : lesson.title}</Name>
          <button type="button" onClick={() => go(0)} aria-label="Salir de la guía" className={`${ROUND} -mr-3`}><IconX size={24} aria-hidden /></button>
        </div>
        <ol aria-label="Pasos" className="mt-1 flex gap-1.5">
          {[...steps.map((s) => s.title), end.title].map((name, i) => <li key={name} className="flex-1"><button type="button" onClick={() => go(i + 1)} aria-label={`Paso ${i + 1}: ${name}`} aria-current={i + 1 === at ? 'step' : undefined} className="guide-dot" data-done={i + 1 <= at ? '' : undefined} /></li>)}
        </ol>
        {step ? (
          <div key={at} className="guide-step">
            <div className="guide-ask">
              <Title ref={title} tabIndex={-1} className="max-w-[16ch] font-display text-title text-balance text-white outline-none">{step.title}</Title>
              {step.text ? <p className="mt-3 max-w-[38ch] text-lead text-pretty text-mist md:mt-5">{step.text}</p> : null}
              {link ? <Link href={link} className="mt-3 inline-flex min-h-11 items-center gap-2 font-medium text-cyan hover:text-white hover:underline md:mt-5"><IconPlayerPlay size={20} aria-hidden />Verlo en el video</Link> : null}
            </div>
            <div className="guide-sheet min-w-0 rounded-3xl bg-white p-5 text-text sm:p-8 lg:p-10"><StepBody step={step} /></div>
          </div>
        ) : (
          <div key={at} className="guide-step guide-end">
            <div className="guide-ask">
              <Title ref={title} tabIndex={-1} className="max-w-[16ch] font-display text-title text-balance text-white outline-none">{end.title}</Title>
              <p className="mt-3 max-w-[38ch] text-lead text-pretty text-mist md:mt-5">{end.text}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href={end.go[1]} className={siteButton('cyan', 'group')}>{end.go[0]}<Arrow /></Link>
                <a href={`/guias/${name}.pdf`} download={`${guide.title}.pdf`} className={siteButton('outline-dark')}><IconDownload size={20} aria-hidden />Descargar en PDF</a>
              </div>
              {under ? null : <After next={next} course={course} asks={asks} />}
            </div>
            {figure}
          </div>
        )}
        {step ? <div className="guide-move">
          <button type="button" onClick={() => go(at - 1)} aria-label="Paso anterior" className={`${ROUND} -ml-3`}><IconArrowLeft size={24} aria-hidden /></button>
          <p className="tnum text-mist" aria-hidden>{at} de {steps.length}</p>
          <button type="button" onClick={() => go(at + 1)} className={siteButton('white', 'group')}>{at === steps.length ? 'Terminar' : 'Siguiente'}<Arrow /></button>
        </div> : null}
      </Wrap>
    </div>
  );
}

const MORE = 'group mt-6 inline-flex min-h-11 items-center gap-2 text-left font-medium text-white hover:underline';
/** Lo que sigue al terminar: la próxima pieza, o contar cómo le fue. */
function After({ next, course, asks }: { next: LessonCard | null; course: CourseDetail; asks: boolean }): ReactNode {
  if (next) return <Link href={lessonPath(course, next)} className={MORE}>Sigue con “{next.title}”<Arrow /></Link>;
  return asks ? <button type="button" onClick={goToSurvey} className={MORE}>Cuéntanos cómo te fue<Arrow /></button> : null;
}
