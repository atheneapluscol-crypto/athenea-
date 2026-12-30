import { IconFileText } from '@tabler/icons-react';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { GuideLesson } from '@/components/site/guide';
import { NextStep, PdfLesson, ReadMark, TextLesson, VideoLesson } from '@/components/site/lesson';
import { JoinGate, Members } from '@/components/site/members';
import { Arrow, H2, siteButton, Wrap } from '@/components/site/parts';
import { CourseTile, FILL, LessonTile, WIDTH } from '@/components/site/pieces';
import { Prose, Steps } from '@/components/site/prose';
import { SurveyBand } from '@/components/site/survey';
import { GUIDES } from '@/guides';
import { plain, spans } from '@/lib/copy';
import { seenIn } from '@/lib/guide';
import { shared } from '@/lib/picture';
import { getCourse, getCourses, getLesson } from '@/lib/public-api';
import { courseHome, fills, joining, lessonPath, optional, upNext } from '@/lib/training';

export const revalidate = 21600;
export const generateStaticParams = () => [];
type Props = { params: Promise<{ slug: string; pieza: string }> };

async function load(params: Props['params']) {
  const { slug, pieza } = await params, course = await getCourse(slug);
  if (!course) notFound();
  const at = course.lessons.findIndex((l) => l.id === pieza);
  // Un enlace compartido a algo que ya no está lleva a la capacitación, no a un error
  if (at < 0) redirect(courseHome(course));
  return { course, at, lesson: course.lessons[at]! };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { course, lesson } = await load(params);
  return { title: lesson.title, description: plain(lesson.summary ?? course.description ?? course.title).slice(0, 160), alternates: { canonical: lessonPath(course, lesson) }, ...shared(lesson.thumbUrl) };
}

export default async function LessonPage({ params }: Props) {
  const { course, at, lesson } = await load(params);
  const [content, all] = await Promise.all([getLesson(lesson.id), getCourses()]);
  if (!content) notFound();
  // Quien se está uniendo solo tiene por delante lo de unirse
  const full = course.initial ? [] : optional(all).filter((c) => c.lessons.length), after = full.length > 1 ? full[(full.findIndex((c) => c.id === course.id) + 1) % full.length]! : null;
  const last = at === course.lessons.length - 1, rest = course.initial ? [] : upNext(course.lessons, at, 5), video = lesson.kind === 'video';
  // Al terminar la capacitación, lo primero que se propone es la otra
  const next = after ? (last ? [after, ...rest] : [...rest, after]) : rest, widths = spans(next.length);
  // Mientras se publica una versión, la de antes no dice qué guía lleva; y una que ya no existe deja ver el PDF o el texto
  const name = lesson.guide && Object.hasOwn(GUIDES, lesson.guide) ? lesson.guide : null, guide = name ? { name, guide: GUIDES[name]!, links: seenIn(GUIDES[name]!.steps, all) } : null;
  const body = guide && !video ? null : content.body;
  const support = [...(video && content.documentUrl && !guide ? [{ title: 'La guía de este video, en PDF', url: content.documentUrl }] : []), ...content.resources];

  const text = !video && !guide && !content.documentUrl;
  const closing = course.initial ? <NextStep course={course} lesson={lesson} /> : <SurveyBand course={course} />;

  const page = (
    <>
      {video ? <VideoLesson key={lesson.id} course={course} lesson={lesson} /> : guide ? <GuideLesson key={lesson.id} course={course} lesson={lesson} next={course.lessons[at + 1] ?? null} {...guide} /> : content.documentUrl ? <PdfLesson key={lesson.id} course={course} lesson={lesson} url={content.documentUrl} next={course.lessons[at + 1] ?? null} /> : <TextLesson course={course} lesson={lesson} />}
      {text ? null : closing}
      {body || support.length ? (
        <Wrap className="pt-12 md:pt-16">
          {body ? video ? <Prose text={body} /> : <Steps text={body} /> : null}
          {text ? <ReadMark key={lesson.id} lesson={lesson.id} /> : null}
          {support.length ? (
            <section aria-labelledby="apoyo" className={body ? 'mt-12' : ''}>
              <h2 id="apoyo" className="font-display text-piece">Material de apoyo</h2>
              <ul className="mt-5 flex flex-wrap gap-3">{support.map((r) => <li key={r.url} className="max-w-full"><a href={r.url} target="_blank" rel="noopener" className={siteButton('outline', 'group max-w-full')}><IconFileText size={20} aria-hidden className="shrink-0 text-brand" /><span className="truncate">{r.title}</span><Arrow out className="text-muted" /></a></li>)}</ul>
            </section>
          ) : null}
        </Wrap>
      ) : null}
      {video && guide ? <GuideLesson key={`guia-${lesson.id}`} course={course} lesson={lesson} under {...guide} /> : null}
      {text ? closing : null}
      {next.length ? (
        <Wrap className="py-16 md:py-24">
          <section aria-labelledby="sigue">
            <H2 inner id="sigue" className="mb-8 md:mb-10">Sigue con</H2>
            <ul className="grid gap-4 sm:grid-cols-2 md:gap-5 lg:grid-cols-6">
              {next.map((item, i) => ('lessons' in item
                ? <li key={item.id} className={`${WIDTH[widths[i]!]} ${fills(widths, i) ? FILL : ''}`}><CourseTile course={item} width={widths[i]!} /></li>
                : <LessonTile key={item.id} course={course} lesson={item} width={widths[i]!} fill={fills(widths, i)} />))}
            </ul>
          </section>
        </Wrap>
      ) : course.initial && !body && !guide && !support.length ? null : <div className="h-20" />}
    </>
  );
  return !course.initial && joining(all) ? <Members otherwise={<JoinGate heading="h1" />}>{page}</Members> : page;
}
