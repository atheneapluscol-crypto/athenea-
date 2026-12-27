import { IconArrowUpRight, IconFileText } from '@tabler/icons-react';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { PdfLesson, TextLesson, VideoLesson } from '@/components/site/lesson';
import { H2, siteButton, Wrap } from '@/components/site/parts';
import { CourseTile, FILL, LessonTile, WIDTH } from '@/components/site/pieces';
import { Prose, Steps } from '@/components/site/prose';
import { plain, spans } from '@/lib/copy';
import { getCourse, getCourses, getLesson } from '@/lib/public-api';
import { fills, lessonPath, upNext } from '@/lib/training';

export const revalidate = 30;
export const generateStaticParams = () => [];
type Props = { params: Promise<{ slug: string; pieza: string }> };

async function load(params: Props['params']) {
  const { slug, pieza } = await params, course = await getCourse(slug);
  if (!course) notFound();
  const at = course.lessons.findIndex((l) => l.id === pieza);
  // Un enlace compartido a algo que ya no está lleva a la capacitación, no a un error
  if (at < 0) redirect(`/capacitaciones/${course.slug}`);
  return { course, at, lesson: course.lessons[at]! };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { course, lesson } = await load(params);
  return { title: lesson.title, description: plain(lesson.summary ?? course.description ?? course.title).slice(0, 160), alternates: { canonical: lessonPath(course, lesson) }, ...(lesson.thumbUrl ? { openGraph: { images: [lesson.thumbUrl] } } : {}) };
}

export default async function LessonPage({ params }: Props) {
  const { course, at, lesson } = await load(params);
  const [content, all] = await Promise.all([getLesson(lesson.id), getCourses()]);
  if (!content) notFound();
  const full = all.filter((c) => c.lessons.length), after = full.length > 1 ? full[(full.findIndex((c) => c.id === course.id) + 1) % full.length]! : null;
  const last = at === course.lessons.length - 1, rest = upNext(course.lessons, at, 5), video = lesson.kind === 'video';
  // Al terminar la capacitación, lo primero que se propone es la otra
  const next = after ? (last ? [after, ...rest] : [...rest, after]) : rest, widths = spans(next.length);
  const support = [...(video && content.documentUrl ? [{ title: 'La guía de este video, en PDF', url: content.documentUrl }] : []), ...content.resources];

  return (
    <>
      {video ? <VideoLesson key={lesson.id} course={course} lesson={lesson} /> : content.documentUrl ? <PdfLesson key={lesson.id} course={course} lesson={lesson} url={content.documentUrl} next={course.lessons[at + 1] ?? null} /> : <TextLesson course={course} lesson={lesson} />}
      {content.body || support.length ? (
        <Wrap className="pt-12 md:pt-16">
          {content.body ? video || content.documentUrl ? <Prose text={content.body} /> : <Steps text={content.body} /> : null}
          {support.length ? (
            <section aria-labelledby="apoyo" className={content.body ? 'mt-12' : ''}>
              <h2 id="apoyo" className="font-display text-2xl font-medium tracking-[-0.02em]">Material de apoyo</h2>
              <ul className="mt-5 flex flex-wrap gap-3">{support.map((r) => <li key={r.url} className="max-w-full"><a href={r.url} target="_blank" rel="noopener" className={siteButton('outline', 'max-w-full')}><IconFileText size={20} aria-hidden className="shrink-0 text-brand" /><span className="truncate">{r.title}</span><IconArrowUpRight size={18} aria-hidden className="shrink-0 text-muted" /></a></li>)}</ul>
            </section>
          ) : null}
        </Wrap>
      ) : null}
      {next.length ? (
        <Wrap className="py-16 md:py-24">
          <section aria-labelledby="sigue">
            <H2 id="sigue" className="mb-8 md:mb-10">Sigue con</H2>
            <ul className="grid gap-4 sm:grid-cols-2 md:gap-5 lg:grid-cols-6">
              {next.map((item, i) => ('lessons' in item
                ? <li key={item.id} className={`${WIDTH[widths[i]!]} ${fills(widths, i) ? FILL : ''}`}><CourseTile course={item} width={widths[i]!} /></li>
                : <LessonTile key={item.id} course={course} lesson={item} width={widths[i]!} fill={fills(widths, i)} />))}
            </ul>
          </section>
        </Wrap>
      ) : <div className="h-20" />}
    </>
  );
}
