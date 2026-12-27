import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Classroom } from '@/components/site/classroom';
import { PageHead, Wrap } from '@/components/site/parts';
import { plain } from '@/lib/copy';
import { getCourse, getCourses } from '@/lib/public-api';

export const revalidate = 30;
export const generateStaticParams = () => [];
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const course = await getCourse((await params).slug);
  return course ? { title: course.title, description: course.description ? plain(course.description).slice(0, 160) : undefined, alternates: { canonical: `/capacitaciones/${course.slug}` } } : {};
}

export default async function CoursePage({ params }: Props) {
  const [course, all] = await Promise.all([getCourse((await params).slug), getCourses()]);
  if (!course) notFound();
  if (course.lessons.length) {
    const full = all.filter((c) => c.lessons.length), at = full.findIndex((c) => c.id === course.id);
    return <Classroom course={course} after={full.length > 1 ? full[(at + 1) % full.length]! : null} />;
  }
  return (
    <>
      <PageHead title={course.title} description={course.description} trail={[{ href: '/capacitaciones', label: 'Capacitaciones' }]} />
      <Wrap className="py-24 text-center text-muted">Pronto publicaremos los videos y las guías.</Wrap>
    </>
  );
}
