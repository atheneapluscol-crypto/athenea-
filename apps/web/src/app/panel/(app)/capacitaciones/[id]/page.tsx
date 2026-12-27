'use client';
import { useParams } from 'next/navigation';
import { CourseEditor } from '@/components/course-editor';
import { CourseGate } from '@/components/course-gate';

export default function EditCourse() {
  const { id } = useParams<{ id: string }>();
  return <CourseGate id={id}>{(course) => <CourseEditor key={id} course={course} />}</CourseGate>;
}
