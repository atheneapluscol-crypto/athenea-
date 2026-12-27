'use client';
import type { CourseCard, LessonKind } from '@athenea/contracts';
import { useState } from 'react';
import { around, fills } from '@/lib/training';
import { H2 } from './parts';
import { CourseTile, LessonTile } from './pieces';

const KINDS = [['all', 'Todo'], ['video', 'Videos'], ['guide', 'Guías']] as const;

/** Cada capacitación es un mosaico: su ficha en azul y, alrededor, sus videos y guías. La ficha cambia de lado para dar ritmo. */
export function Library({ courses }: { courses: CourseCard[] }) {
  const [kind, setKind] = useState<'all' | LessonKind>('all');
  const all = courses.flatMap((c) => c.lessons);
  const count = (k: typeof kind) => (k === 'all' ? all.length : all.filter((l) => l.kind === k).length);
  const shown = courses.map((course) => ({ course, lessons: course.lessons.filter((l) => kind === 'all' || l.kind === kind) })).filter((c) => c.lessons.length);
  return (
    <section id="videos" aria-labelledby="titulo-videos">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-x-10 gap-y-6 md:mb-10">
        <H2 inner id="titulo-videos">Videos y guías</H2>
        {count('video') && count('guide') ? (
        <div role="group" aria-label="Qué quieres ver" className="inline-flex rounded-full bg-ice p-1">
          {KINDS.map(([value, label]) => <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)} className="inline-flex h-11 items-center gap-2 rounded-full px-4.5 font-medium text-text transition-colors duration-200 hover:text-ink aria-pressed:bg-ink aria-pressed:text-white">{label}<span className="tnum opacity-70">{count(value)}</span></button>)}
        </div>
      ) : null}
      </div>
      <div className="space-y-14 md:space-y-20">
        {shown.map(({ course, lessons }, i) => {
          const widths = around(lessons.length);
          return (
            <section key={course.id} aria-label={course.title} className="grid gap-4 [grid-auto-flow:dense] sm:grid-cols-2 md:gap-5 lg:grid-cols-6">
              <div className={`sm:max-lg:col-span-2 lg:row-span-2 ${i % 2 ? 'lg:col-span-2 lg:col-start-5' : 'lg:col-span-2'}`}><CourseTile course={course} tall level="h3" /></div>
              <ul className="contents">{lessons.map((l, n) => <LessonTile key={l.id} course={course} lesson={l} width={widths[n]!} tall={lessons.length === 1} fill={fills(widths, n)} />)}</ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}
