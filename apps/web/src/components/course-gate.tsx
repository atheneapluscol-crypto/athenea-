'use client';
import type { ReactNode } from 'react';
import type { Course } from '@/lib/types';
import { useCourses } from './course-parts';
import { Empty, Failed, LinkButton, Skeleton } from './ui';

/** Espera la capacitación de la dirección y dice con calma si ya no existe. */
export function CourseGate({ id, children }: { id: string; children: (course: Course) => ReactNode }) {
  const { data, error, refetch } = useCourses();
  if (error && !data) return <Failed error={error} retry={() => void refetch()} />;
  if (!data) return <div role="status" aria-label="Cargando" className="space-y-6"><Skeleton className="h-7 w-40" /><Skeleton className="h-44" /><Skeleton className="h-24" /><Skeleton className="h-48" /></div>;
  const course = data.find((c) => c.id === id);
  return course ? children(course) : <Empty title="Esta capacitación ya no existe" action={<LinkButton href="/panel/capacitaciones">Ver capacitaciones</LinkButton>} />;
}
