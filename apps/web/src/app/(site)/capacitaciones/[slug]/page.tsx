import { IconArrowRight } from '@tabler/icons-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { siteButton, Wrap } from '@/components/site/parts';
import { CourseFigure, LessonTile } from '@/components/site/pieces';
import { Stage } from '@/components/site/stage';
import { plain, spans } from '@/lib/copy';
import { getCourse } from '@/lib/public-api';
import { courseMeta, fills, lessonPath } from '@/lib/training';

export const revalidate = 30;
export const generateStaticParams = () => [];
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const course = await getCourse((await params).slug);
  return course ? { title: course.title, description: course.description ? plain(course.description).slice(0, 160) : undefined, alternates: { canonical: `/capacitaciones/${course.slug}` }, ...(course.coverUrl ? { openGraph: { images: [course.coverUrl] } } : {}) } : {};
}

export default async function CoursePage({ params }: Props) {
  const course = await getCourse((await params).slug);
  if (!course) notFound();
  const { lessons } = course, widths = spans(lessons.length), first = lessons[0];
  return (
    <>
      <Stage trail={[{ href: '/capacitaciones', label: 'Capacitaciones' }]} title={course.title} text={course.description ? plain(course.description) : null} meta={first ? courseMeta(lessons) : 'Pronto publicaremos los videos y las guías.'}
        action={first ? <Link href={lessonPath(course, first)} className={siteButton('cyan', 'group h-14 px-7 text-lg')}>Empezar<IconArrowRight size={21} aria-hidden className="transition-transform duration-300 ease-out group-hover:translate-x-1" /></Link> : null}>
        <CourseFigure course={course} className={course.coverUrl ? 'my-10' : 'stage-glyph'} />
      </Stage>
      {first ? <Wrap className="py-12 md:py-16"><h2 className="sr-only">Videos y guías de esta capacitación</h2><ul className="grid gap-4 sm:grid-cols-2 md:gap-5 lg:grid-cols-6">{lessons.map((l, i) => <LessonTile key={l.id} course={course} lesson={l} width={widths[i]!} fill={fills(widths, i)} />)}</ul></Wrap> : null}
    </>
  );
}
