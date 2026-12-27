'use client';
import { useParams } from 'next/navigation';
import { CourseEditor, useCourses } from '@/components/courses';
import { Empty, Failed, LinkButton, SkeletonRows } from '@/components/ui';

export default function EditCourse() {
  const { id } = useParams<{ id: string }>();
  const { data, error, isPending, refetch } = useCourses();
  if (error) return <Failed error={error} retry={() => void refetch()} />;
  if (isPending) return <SkeletonRows />;
  const course = data.find((c) => c.id === id);
  return course ? <CourseEditor key={id} course={course} /> : <Empty title="Esta capacitación ya no existe" action={<LinkButton href="/panel/capacitaciones">Ver capacitaciones</LinkButton>} />;
}
