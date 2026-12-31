import type { CourseCard, LessonCard } from '@athenea/contracts';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { plain } from '@/lib/copy';
import { courseMeta, lessonMeta, lessonPath } from '@/lib/training';
import { Glyph, pieceOf } from './glyphs';
import { Foot, Photo } from './parts';

/** El triángulo de reproducir, tallado como las figuras. */
export const Play = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 60 68" aria-hidden className={`drop-shadow-[0_6px_14px_rgb(3_9_23/0.55)] ${className}`}>
    <path d="M2 2L58 34L46 34L11 14z" fill="#1fe0f8" /><path d="M58 34L2 66L11 54L46 34z" fill="#0766bd" /><path d="M2 66L2 2L11 14L11 54z" fill="#6df1ff" /><path d="M11 14L46 34L11 54z" fill="#e6fdff" />
  </svg>
);

/** Una pantalla con el bisel de las figuras y, adentro, la imagen del video. */
export const Screen = ({ className = '', children }: { className?: string; children?: ReactNode }) => (
  <span className={`screen tile-night relative isolate block aspect-video bg-night-up ${className}`}>{children}</span>
);

const PAGE = 'M6 6H82L114 38V150H6z';
/** Una guía sin páginas que mostrar: hojas dibujadas, con la punta doblada. */
export const Sheets = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 210 200" aria-hidden className={className}>
    <g transform="translate(78 26) rotate(15)"><path d={PAGE} fill="#0766bd" /><path d="M82 6L114 38H82z" fill="#0a4f9e" /></g>
    <g transform="translate(54 20) rotate(5)"><path d={PAGE} fill="#14a5ef" /><path d="M82 6L114 38H82z" fill="#0766bd" /></g>
    <g transform="translate(22 32) rotate(-6)">
      <path d={PAGE} fill="#fff" /><path d="M114 38V150H6z" fill="#e4f5fd" /><path d="M82 6L114 38H82z" fill="#0bd4f9" /><path d="M82 38H114L98 54z" fill="#b9def3" />
      <path d="M22 34H64V46H22z" fill="#0a8fea" /><path d="M22 34H64L22 46z" fill="#1fe0f8" /><path d="M22 64H98M22 80H98M22 96H78M22 118H98M22 134H90" stroke="#a9cfe9" strokeWidth="6" />
    </g>
  </svg>
);

/** El día de una sesión: una hoja de calendario tallada como las figuras. Sin día, la estrella de la marca: aún no hay fecha. */
export const DayLeaf = ({ day, weekday, month, className }: { day?: number; weekday?: string; month: string; className?: string }) => (
  <svg viewBox="0 0 200 200" aria-hidden className={className} style={{ fontFamily: 'var(--font-grotesk), sans-serif', fontWeight: 500 }}>
    <path d="M14 34H186L176 44H24z" fill="#1fe0f8" /><path d="M186 34V188L176 178V44z" fill="#0073e5" /><path d="M186 188H14L24 178H176z" fill="#0a4f9e" /><path d="M14 188V34L24 44V178z" fill="#14b4f4" />
    <path d="M24 44H176V178H24z" fill="#fff" /><path d="M176 82V178H70z" fill="#e4f5fd" />
    <path d="M24 44H176V84H24z" fill="#0a8fea" /><path d="M24 44H176L24 84z" fill="#0b7fdc" />
    {[62, 126].map((x) => <g key={x}><path d={`M${x} 16H${x + 6}V56H${x}z`} fill="#6df1ff" /><path d={`M${x + 6} 16H${x + 12}V56H${x + 6}z`} fill="#0766bd" /></g>)}
    <text x="100" y="73" textAnchor="middle" fontSize="22" fill="#fff">{month.slice(0, 3)}</text>
    {day ? <><text x="100" y="144" textAnchor="middle" fontSize="66" letterSpacing="-3" fill="#0b1a35">{day}</text>
      <text x="100" y="168" textAnchor="middle" fontSize="19" fill="#2c4a75">{weekday}</text></>
      : <><path d="M100 95L108 123L136 131L108 139L100 167L92 139L64 131L92 123z" fill="#14b4f4" /><path d="M100 95V131H136L108 139L100 167V131H64L92 123z" fill="#0073e5" /></>}
  </svg>
);

type Width = 2 | 3 | 4 | 6;
export const WIDTH = { 2: 'lg:col-span-2', 3: 'lg:col-span-3', 4: 'sm:max-lg:col-span-2 lg:col-span-4', 6: 'sm:max-lg:col-span-2 lg:col-span-6' };
/** Ver `fills`. */
export const FILL = 'sm:max-lg:col-span-2';
const TILE = 'tile group relative isolate flex flex-col overflow-hidden rounded-3xl p-6 lg:p-8';
const COVER = 'after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-4 focus-visible:after:outline-current';
const NAME = 'font-display text-piece text-balance';

/** Un video o una guía en el mosaico: los videos de noche, las guías en claro. */
export function LessonTile({ course, lesson, width = 2, tall = false, fill = false }: { course: CourseCard; lesson: LessonCard; width?: Width; tall?: boolean; fill?: boolean }) {
  const video = lesson.kind === 'video', wide = width > 2, image = lesson.thumbUrl ?? course.coverUrl;
  return (
    <li className={`${TILE} min-h-60 lg:min-h-72 ${WIDTH[width]} ${fill ? FILL : ''} ${tall ? 'lg:row-span-2' : ''} ${video ? 'tile-night bg-night text-white' : 'bg-ice'}`}>
      <h3 className={`${NAME} line-clamp-4 ${wide ? 'max-w-[16ch]' : 'max-w-[15ch]'} ${video ? 'text-white' : 'text-ink'}`}><Link href={lessonPath(course, lesson)} className={COVER}>{lesson.title}</Link></h3>
      {lesson.summary ? <p className={`mt-3 line-clamp-3 text-pretty ${wide ? 'max-w-[min(34ch,44%)] max-sm:hidden' : 'hidden'} ${video ? 'text-mist' : 'text-text'}`}>{plain(lesson.summary)}</p> : null}
      <Foot className={video ? 'text-white' : 'text-ink'}>{lessonMeta(lesson)}</Foot>
      {video ? (
        <Screen className={`tile-glyph pointer-events-none absolute! -z-1 ${tall ? '-right-8 -bottom-8 w-[74%]' : wide ? '-right-10 -bottom-8 w-[60%] sm:-right-8 sm:-bottom-10 sm:w-[52%]' : '-right-10 -bottom-8 w-[60%]'}`}>
          {image ? <Photo src={image} alt="" sizes="(min-width: 1024px) 28rem, 70vw" upTo={960} /> : null}<Play className="absolute top-[36%] left-[40%] h-[34%]" />
        </Screen>
      ) : lesson.guide ? <Glyph piece={pieceOf(lesson.title, 'bubble')} className={`tile-glyph pointer-events-none absolute -z-1 ${tall ? '-right-8 bottom-10 w-56 lg:w-72' : wide ? '-right-8 -bottom-10 w-44 lg:right-2 lg:-bottom-8 lg:w-64' : '-right-8 -bottom-9 w-44'}`} />
        : <Sheets className={`tile-glyph pointer-events-none absolute -z-1 drop-shadow-[0_12px_18px_rgb(12_48_104/0.2)] ${tall ? '-right-6 -bottom-16 w-[62%]' : wide ? '-right-9 -bottom-14 w-52 lg:right-2 lg:-bottom-20 lg:w-80' : '-right-9 -bottom-14 w-52'}`} />}
    </li>
  );
}

/** Una capacitación completa, con la figura de lo que enseña. */
export function CourseTile({ course, width = 2, tall = false, level: Title = 'h3' }: { course: CourseCard; width?: Width; tall?: boolean; level?: 'h2' | 'h3' }) {
  const wide = width > 2;
  return (
    <div className={`${TILE} h-full min-h-64 text-white lg:min-h-72 tile-azure bg-azure`}>
      <Title className={`${NAME} line-clamp-4 max-w-[15ch] text-white`}><Link href={`/capacitaciones/${course.slug}`} className={COVER}>{course.title}</Link></Title>
      {course.description && (wide || tall) ? <p className={`mt-3 line-clamp-4 text-pretty text-white/85 ${wide ? 'max-w-[min(34ch,62%)]' : 'max-w-[32ch]'}`}>{plain(course.description)}</p> : null}
      <Foot className={tall ? 'pt-64! sm:max-lg:pt-6!' : wide ? 'max-sm:max-w-[9rem]' : 'max-w-[9rem]'}>{courseMeta(course.lessons)}</Foot>
      <CourseFigure course={course} className={`tile-glyph pointer-events-none absolute -z-1 ${tall ? '-right-10 bottom-14 w-60 sm:max-lg:-bottom-10 lg:bottom-16 lg:w-76' : wide ? '-right-8 -bottom-12 w-48 lg:-right-4 lg:-bottom-14 lg:w-80' : '-right-9 -bottom-10 w-48 lg:w-52'}`} />
    </div>
  );
}

/** La portada que puso el dueño, enmarcada; si no hay, la figura de lo que enseña. */
export const CourseFigure = ({ course, className }: { course: CourseCard; className: string }) => (course.coverUrl
  ? <Screen className={className}><Photo src={course.coverUrl} alt="" sizes="(min-width: 1024px) 34rem, 80vw" /></Screen>
  : <Glyph piece={pieceOf(course.title, 'cap')} className={className} />);
