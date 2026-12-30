'use client';
import type { CourseStats, TrainingStats } from '@athenea/contracts';
import { IconArrowLeft, IconPlayerPlayFilled, IconStarFilled } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { inOrder, useReorder } from '@/lib/arrange';
import { api } from '@/lib/api';
import { count, plural } from '@/lib/format';
import { courseMeta, lessonMeta } from '@/lib/training';
import type { Course, Lesson } from '@/lib/types';
import { Glyph, pieceOf } from './site/glyphs';
import { Sheets } from './site/pieces';
import { Skeleton, Thumb, cx } from './ui';

export const useCourses = () => useQuery({ queryKey: ['courses'], queryFn: () => api<Course[]>('/admin/training/courses') });
export const useStats = () => useQuery({ queryKey: ['training-stats'], queryFn: () => api<TrainingStats>('/admin/training/stats'), refetchInterval: 60_000 });
export const NONE: CourseStats = { people: 0, finished: 0, recent: 0, answers: 0, score: null, lessons: {} };

const card = (l: Lesson) => ({ kind: l.videoId ? 'video' as const : 'guide' as const, hasDocument: Boolean(l.documentUrl), guide: l.guide, durationSeconds: l.durationSeconds });
export const pieceMeta = (l: Lesson) => (l.videoId || l.documentUrl || l.guide || l.body ? lessonMeta(card(l)) : 'Vacía');
export const contents = (c: Course) => courseMeta(c.lessons.map(card)) || 'Sin videos ni guías';
/** Por qué no la ve nadie, si es el caso. */
export const away = (c: Course) => (!c.published ? 'Borrador, no sale en la página' : c.lessons.length ? null : 'Vacía, falta agregarle algo');

export const useCourseOrder = (courses: Course[]) => useReorder<Course[]>('courses', '/admin/training/courses/order', courses.map((c) => c.id), inOrder);
export const useLessonOrder = (course: Course) => useReorder<Course[]>('courses', `/admin/training/courses/${course.id}/lessons/order`, course.lessons.map((l) => l.id), (all, ids) => all.map((c) => (c.id === course.id ? { ...c, lessons: inOrder(c.lessons, ids) } : c)));

/** Una pieza como se reconoce en la página: el video por su imagen, la guía por sus hojas. */
export const PieceThumb = ({ lesson, className }: { lesson: Pick<Lesson, 'videoId' | 'thumbUrl'>; className?: string }) => (
  <span className={cx('relative grid aspect-video shrink-0 place-items-center overflow-hidden rounded-lg', lesson.videoId ? 'bg-night-up' : 'bg-ice', className)}>
    {lesson.videoId ? <>{lesson.thumbUrl ? <Thumb src={lesson.thumbUrl} className="absolute inset-0 size-full rounded-none! border-0! bg-night-up" /> : null}<span className="relative grid size-7 place-items-center rounded-full bg-night/75 text-white"><IconPlayerPlayFilled size={14} aria-hidden /></span></> : <Sheets className="absolute inset-0 m-auto size-[82%]" />}
  </span>
);
/** La portada, o la figura que la página le pone cuando no tiene. */
export const CourseCover = ({ course, className }: { course: Pick<Course, 'title' | 'coverUrl'>; className?: string }) => (course.coverUrl
  ? <Thumb src={course.coverUrl} className={cx('aspect-video border-0! bg-canvas', className)} />
  : <span className={cx('relative block aspect-video shrink-0 overflow-hidden rounded-lg bg-azure', className)}><Glyph piece={pieceOf(course.title, 'cap')} className="absolute inset-0 m-auto size-[86%] object-contain" /></span>);

export const Score = ({ value }: { value: number }) => <span className="tnum inline-flex items-center gap-1 whitespace-nowrap"><IconStarFilled size={14} aria-hidden className="text-brand" />{value.toLocaleString('es-CO', { maximumFractionDigits: 1 })}<span className="sr-only"> de 5</span></span>;

const LINK = 'flex scroll-my-2 items-center gap-2.5 rounded-lg py-1.5 pr-2.5 pl-2 -outline-offset-2 transition-colors duration-150';
const Side = ({ label, back, children }: { label: string; back: { href: string; text: string }; children: React.ReactNode }) => (
  <aside aria-label={label} className="sticky top-6 flex h-[calc(100dvh-3.75rem)] flex-col self-start max-xl:hidden">
    <Link href={back.href} className="mb-3 -ml-1 inline-flex min-h-9 items-center gap-1.5 self-start rounded-lg px-1 font-medium text-ink hover:text-brand"><IconArrowLeft size={18} aria-hidden className="shrink-0" /><span className="line-clamp-2">{back.text}</span></Link>
    <div className="-mr-3 min-h-0 flex-1 overflow-y-auto border-t border-line pt-2 pr-2 [scrollbar-width:thin]">{children}</div>
  </aside>
);

/** Con una capacitación abierta, las demás quedan al lado; con un video o una guía abierta, los de esa capacitación. */
export function CourseSide({ id, piece }: { id: string; piece?: string }) {
  const { data } = useCourses(), { data: stats } = useStats();
  const course = data?.find((c) => c.id === id);
  if (piece && course) return (
    <Side label="Videos y guías" back={{ href: `/panel/capacitaciones/${id}`, text: course.title }}>
      <ol>{course.lessons.map((l) => <li key={l.id}><Link href={`/panel/capacitaciones/${id}/${l.id}`} aria-current={l.id === piece ? 'true' : undefined} className={cx(LINK, l.id === piece ? 'bg-brand-wash' : 'hover:bg-canvas')}><PieceThumb lesson={l} className="w-16" /><span className="min-w-0"><span className="line-clamp-2 leading-tight font-medium text-ink">{l.title}</span><span className="tnum block text-xs text-muted">{pieceMeta(l)}</span></span></Link></li>)}</ol>
    </Side>
  );
  return (
    <Side label="Capacitaciones" back={{ href: '/panel/capacitaciones', text: 'Todas las capacitaciones' }}>
      {data ? <ul>{data.map((c) => { const people = stats?.courses[c.id]?.people ?? 0; return <li key={c.id}><Link href={`/panel/capacitaciones/${c.id}`} aria-current={c.id === id ? 'true' : undefined} className={cx(LINK, c.id === id ? 'bg-brand-wash' : 'hover:bg-canvas')}><CourseCover course={c} className={cx('w-16', !c.published && 'opacity-50')} /><span className="min-w-0"><span className="line-clamp-2 leading-tight font-medium text-ink">{c.title}</span><span className="tnum block text-xs text-muted">{!c.published ? 'Borrador' : people ? plural(people, 'persona', 'personas') : 'Sin visitas'}</span></span></Link></li>; })}</ul>
        : <div className="space-y-2 pt-1">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-11" />)}</div>}
    </Side>
  );
}

/** Cuántas personas, cuántas terminaron y qué dijeron. */
export const Figures = ({ stats: s }: { stats: CourseStats }) => (
  <dl className="tnum grid grid-cols-[4.25rem_4.75rem_5.25rem] gap-x-4">
    {([['Personas', count(s.people)], ['Terminaron', count(s.finished)], [s.answers ? plural(s.answers, 'encuesta', 'encuestas') : 'Encuestas', s.score === null ? count(s.answers) : <Score key="s" value={s.score} />]] as const).map(([label, value], i) => (
      <div key={i} className="flex flex-col-reverse"><dt className="text-xs text-muted">{label}</dt><dd className={cx('text-lg leading-6 font-semibold', s.people ? 'text-ink' : 'text-muted')}>{value}</dd></div>
    ))}
  </dl>
);
