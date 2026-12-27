'use client';
import type { CourseCard, LessonCard, LessonKind } from '@athenea/contracts';
import { IconArrowRight, IconFileText, IconPlayerPlayFilled } from '@tabler/icons-react';
import Link from 'next/link';
import { useState } from 'react';
import { duration, plain } from '@/lib/copy';
import { courseMeta } from '@/lib/training';
import { Glyph } from './glyphs';
import { Photo } from './parts';

/** Una hoja con la punta doblada, tallada como las demás piezas. */
export const Sheet = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 120 150" aria-hidden className={className}>
    <path d="M6 6H82L114 38V150H6z" fill="#fff" /><path d="M82 6L114 38H82z" fill="#0bd4f9" /><path d="M82 38H114L98 54z" fill="#dbeafc" />
    <path d="M22 34H64V46H22z" fill="#0a8fea" /><path d="M22 34H64L22 46z" fill="#14a5ef" />
    <path d="M22 64H98M22 80H98M22 96H78M22 118H98M22 134H90" stroke="#c9d9ec" strokeWidth="6" />
  </svg>
);

function Tile({ course, lesson }: { course: CourseCard; lesson: LessonCard }) {
  const video = lesson.kind === 'video', image = lesson.thumbUrl ?? course.coverUrl;
  return (
    <li>
      <Link href={`/capacitaciones/${course.slug}#${lesson.id}`} className="tile group block">
        <span className={`relative isolate block aspect-video overflow-hidden rounded-2xl ${video ? 'tile-night bg-night' : 'bg-ice'}`}>
          {!video ? <Sheet className="tile-glyph absolute top-[22%] right-[9%] w-[34%] drop-shadow-[0_10px_18px_rgb(12_48_104/0.18)]" /> : image ? <Photo src={image} alt="" sizes="(min-width: 1024px) 24rem, (min-width: 640px) 50vw, 100vw" className="transition-transform duration-500 ease-out group-hover:scale-[1.03]" /> : <Glyph name={course.title} className="tile-glyph absolute -right-3 -bottom-8 -z-1 w-1/2" />}
          {video ? <span className="absolute bottom-4 left-4 grid size-13 place-items-center rounded-full bg-cyan text-night transition-transform duration-300 ease-out group-hover:scale-108"><IconPlayerPlayFilled size={22} aria-hidden /></span> : <span className="absolute bottom-4 left-4 grid size-13 place-items-center rounded-full bg-white text-brand"><IconFileText size={25} aria-hidden /></span>}
        </span>
        <span className="mt-3.5 block text-lg leading-snug font-medium text-balance text-ink group-hover:text-brand">{lesson.title}</span>
        {lesson.summary ? <span className="mt-1 line-clamp-2 text-pretty text-muted">{plain(lesson.summary)}</span> : null}
        <span className="tnum mt-1 block text-sm text-muted">{[video ? 'Video' : lesson.hasDocument ? 'Guía en PDF' : 'Guía', lesson.durationSeconds > 0 && `${duration(lesson.durationSeconds)}${video ? '' : ' de lectura'}`].filter(Boolean).join(', ')}</span>
      </Link>
    </li>
  );
}

const KINDS = [['all', 'Todo'], ['video', 'Videos'], ['guide', 'Guías']] as const;

export function Library({ courses }: { courses: CourseCard[] }) {
  const [kind, setKind] = useState<'all' | LessonKind>('all');
  const all = courses.flatMap((c) => c.lessons);
  const count = (k: typeof kind) => (k === 'all' ? all.length : all.filter((l) => l.kind === k).length);
  const shown = courses.map((course) => ({ course, lessons: course.lessons.filter((l) => kind === 'all' || l.kind === kind) })).filter((c) => c.lessons.length);
  return (
    <>
      {count('video') && count('guide') ? (
        <div role="group" aria-label="Qué quieres ver" className="mb-10 inline-flex rounded-full bg-ice p-1 md:mb-14">
          {KINDS.map(([value, label]) => <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)} className="inline-flex h-11 items-center gap-2 rounded-full px-4.5 font-medium text-text transition-colors duration-200 hover:text-ink aria-pressed:bg-ink aria-pressed:text-white">{label}<span className="tnum opacity-70">{count(value)}</span></button>)}
        </div>
      ) : null}
      <div className="space-y-16 md:space-y-20">
        {shown.map(({ course, lessons }) => (
          <section key={course.id} aria-labelledby={`tema-${course.id}`}>
            <div className="mb-6 flex flex-wrap items-end justify-between gap-x-10 gap-y-3 md:mb-8">
              <div className="max-w-[60ch]">
                <h2 id={`tema-${course.id}`} className="font-display text-2xl leading-tight font-medium tracking-[-0.025em] text-balance md:text-[2rem]">{course.title}</h2>
                {course.description ? <p className="mt-2 text-pretty text-muted">{plain(course.description)}</p> : null}
              </div>
              <Link href={`/capacitaciones/${course.slug}`} aria-label={`Ver ${course.title} en orden`} className="group inline-flex items-center gap-2 py-1 font-medium text-brand hover:text-ink">Ver en orden<IconArrowRight size={19} aria-hidden className="transition-transform duration-300 ease-out group-hover:translate-x-1" /></Link>
            </div>
            <ul className="grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">{lessons.map((l) => <Tile key={l.id} course={course} lesson={l} />)}</ul>
          </section>
        ))}
      </div>
    </>
  );
}
