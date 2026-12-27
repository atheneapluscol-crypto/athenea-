import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { courseMeta } from '@/components/site/course-row';
import { PageHead, Wrap } from '@/components/site/parts';
import { Player } from '@/components/site/player';
import { plain } from '@/lib/copy';
import { getCourse } from '@/lib/public-api';

export const revalidate = 30;
export const generateStaticParams = () => [];
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const course = await getCourse((await params).slug);
  return course ? { title: course.title, description: course.description ? plain(course.description).slice(0, 160) : undefined, alternates: { canonical: `/capacitaciones/${course.slug}` } } : {};
}

export default async function CoursePage({ params }: Props) {
  const course = await getCourse((await params).slug);
  if (!course) notFound();
  const seconds = course.lessons.reduce((sum, l) => sum + l.durationSeconds, 0);
  return (
    <>
      <PageHead title={course.title} description={course.description} trail={[{ href: '/capacitaciones', label: 'Capacitaciones' }]}><p className="tnum mt-4 text-mist">{courseMeta(course.lessons.length, seconds)}</p></PageHead>
      <Wrap className="py-12 md:py-16">{course.lessons.length ? <Player lessons={course.lessons} /> : <p className="py-12 text-center text-muted">Pronto publicaremos las lecciones.</p>}</Wrap>
    </>
  );
}
