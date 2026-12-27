'use client';
import { useParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { CourseSide } from '@/components/course-parts';

export default function CoursesLayout({ children }: { children: ReactNode }) {
  const { id, pieza } = useParams<{ id?: string; pieza?: string }>();
  if (!id) return children;
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-10 xl:grid-cols-[17rem_minmax(0,1fr)]"><CourseSide id={id} piece={pieza} />{children}</div>;
}
