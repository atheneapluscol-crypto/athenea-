'use client';
import { useParams } from 'next/navigation';
import { CourseGate } from '@/components/course-gate';
import { LessonEditor, NEW } from '@/components/lesson-editor';
import { Empty, LinkButton } from '@/components/ui';

export default function EditLesson() {
  const { id, pieza } = useParams<{ id: string; pieza: string }>();
  return (
    <CourseGate id={id}>{(course) => {
      if (Object.hasOwn(NEW, pieza)) return <LessonEditor key={pieza} course={course} kind={NEW[pieza as keyof typeof NEW]} />;
      const lesson = course.lessons.find((l) => l.id === pieza);
      return lesson ? <LessonEditor key={pieza} course={course} lesson={lesson} kind={lesson.videoId ? 'video' : 'guide'} /> : <Empty title="Este contenido ya no existe" action={<LinkButton href={`/panel/capacitaciones/${id}`}>Ver {course.title}</LinkButton>} />;
    }}</CourseGate>
  );
}
