import { IconArrowRight } from '@tabler/icons-react';
import Link from 'next/link';
import { duration } from '@/lib/copy';
import { plural } from '@/lib/format';
import type { CourseCard } from '@/lib/public-api';
import { Photo } from './parts';

export const courseMeta = (lessons: number, seconds: number) => [plural(lessons, 'lección', 'lecciones'), seconds > 0 && duration(seconds)].filter(Boolean).join(', ');

export function CourseRow({ course, dark }: { course: CourseCard; dark?: boolean }) {
  return (
    <li className={`border-t ${dark ? 'border-white/20' : 'border-line'}`}>
      <Link href={`/capacitaciones/${course.slug}`} className="group flex items-center gap-5 py-6 md:gap-8 md:py-7">
        {course.coverUrl ? <span className="relative aspect-[4/3] w-24 shrink-0 overflow-hidden rounded-xl bg-night md:w-40"><Photo src={course.coverUrl} alt="" sizes="(min-width: 768px) 10rem, 6rem" /></span> : null}
        <span className="min-w-0 flex-1">
          <span className={`block font-display text-xl leading-snug font-medium tracking-[-0.02em] text-balance md:text-2xl ${dark ? 'text-white' : 'text-ink'}`}>{course.title}</span>
          {course.description ? <span className={`mt-1.5 line-clamp-2 max-w-[60ch] ${dark ? 'text-white/80' : 'text-muted'}`}>{course.description}</span> : null}
          <span className={`tnum mt-2 block text-sm ${dark ? 'text-white/80' : 'text-muted'}`}>{courseMeta(course.lessonCount, course.durationSeconds)}</span>
        </span>
        <IconArrowRight size={24} aria-hidden className="shrink-0 transition-transform duration-300 ease-out group-hover:translate-x-1" />
      </Link>
    </li>
  );
}
