import type { CourseCard } from '@athenea/contracts';
import { IconArrowRight } from '@tabler/icons-react';
import Link from 'next/link';
import { courseMeta } from '@/lib/training';
import { Photo } from './parts';

/** Capacitación en la portada, sobre el azul pleno. */
export function CourseRow({ course }: { course: CourseCard }) {
  return (
    <li className="border-t border-white/20">
      <Link href={`/capacitaciones/${course.slug}`} className="group flex items-center gap-5 py-6 md:gap-8 md:py-7">
        {course.coverUrl ? <span className="relative aspect-[4/3] w-24 shrink-0 overflow-hidden rounded-xl bg-night md:w-40"><Photo src={course.coverUrl} alt="" sizes="(min-width: 768px) 10rem, 6rem" /></span> : null}
        <span className="min-w-0 flex-1">
          <span className="block font-display text-xl leading-snug font-medium tracking-[-0.02em] text-balance text-white md:text-2xl">{course.title}</span>
          {course.description ? <span className="mt-1.5 line-clamp-2 max-w-[60ch] text-white/85">{course.description}</span> : null}
          <span className="tnum mt-2 block text-sm text-white/85">{courseMeta(course.lessons)}</span>
        </span>
        <IconArrowRight size={24} aria-hidden className="shrink-0 transition-transform duration-300 ease-out group-hover:translate-x-1" />
      </Link>
    </li>
  );
}
