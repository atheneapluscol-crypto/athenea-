import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DEFAULT_SURVEY, transcriptLines, type CourseCard, type CourseDetail, type CourseInput, type LessonContent, type LessonInput, type SurveyQuestion } from '@athenea/contracts';
import type { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { CacheService } from '../../platform/cache.service.js';
import { PrismaService } from '../../platform/prisma.service.js';
import { slugify } from '../../platform/text.js';
import { MediaService } from '../media/index.js';

const LESSON_ORDER = [{ position: 'asc' as const }, { id: 'asc' as const }];
const COURSE = {
  id: true, slug: true, title: true, description: true, coverUrl: true, initial: true,
  lessons: { orderBy: LESSON_ORDER, select: { id: true, title: true, summary: true, durationSeconds: true, videoId: true, documentUrl: true, guide: true } },
} satisfies Prisma.CourseSelect;

const sameItems = (current: { id: string }[], ids: string[]) => current.length === ids.length && current.every((c) => ids.includes(c.id));

@Injectable()
export class TrainingService {
  constructor(private readonly db: PrismaService, private readonly cache: CacheService, private readonly media: MediaService) {}

  /** Todo lo publicado: cada capacitación con sus videos y guías, sin el contenido. */
  coursesJson() {
    return this.cache.json('training', 'list', async () => {
      const courses = await this.db.course.findMany({ where: { published: true }, orderBy: [{ position: 'asc' }, { id: 'asc' }], select: COURSE });
      return courses.map((c) => this.card(c));
    });
  }

  courseJson(slug: string) {
    return this.cache.json('training', `course:${slug}`, async () => {
      const course = await this.db.course.findFirst({ where: { slug, published: true }, select: { ...COURSE, survey: true } });
      if (!course) throw new NotFoundException('Capacitación no encontrada');
      const { survey, ...card } = course;
      return { ...this.card(card), survey: survey as SurveyQuestion[] } satisfies CourseDetail;
    });
  }

  /** Abierta a todos, como el resto del sitio. El enlace del video vence, por eso se firma en cada visita. */
  async lesson(id: string): Promise<LessonContent> {
    const json = await this.cache.json('training', `lesson:${id}`, async () => {
      const lesson = await this.db.lesson.findFirst({ where: { id, course: { published: true } }, select: { id: true, body: true, videoId: true, transcript: true, documentUrl: true, resources: true } });
      if (!lesson) throw new NotFoundException('Lección no encontrada');
      return { ...lesson, transcript: transcriptLines(lesson.transcript ?? '') };
    });
    const { videoId, ...rest } = JSON.parse(json) as Omit<LessonContent, 'videoUrl'> & { videoId: string | null };
    return { ...rest, videoUrl: videoId ? this.media.playbackUrl(videoId) : null };
  }

  // ---- Administración ----
  async adminList() {
    const courses = await this.db.course.findMany({ orderBy: [{ position: 'asc' }, { id: 'asc' }], include: { lessons: { orderBy: LESSON_ORDER } } });
    return courses.map((c) => ({ ...c, lessons: c.lessons.map((l) => ({ ...l, thumbUrl: l.videoId ? this.media.thumbUrl(l.videoId) : null })) }));
  }
  async createCourse({ slug, position, ...data }: z.output<typeof CourseInput>) {
    const last = position ?? ((await this.db.course.aggregate({ _max: { position: true } }))._max.position ?? -1) + 1;
    return this.write(this.onlyInitial(data.initial, (tx) => tx.course.create({ data: { ...data, survey: DEFAULT_SURVEY, position: last, slug: slug ?? slugify(data.title) } })));
  }
  updateCourse(id: string, data: z.output<typeof CourseInput>) { return this.write(this.onlyInitial(data.initial, (tx) => tx.course.update({ where: { id }, data }))); }
  async removeCourse(id: string) { await this.write(this.db.course.delete({ where: { id } })); }

  async reorderCourses(ids: string[]) {
    const current = await this.db.course.findMany({ select: { id: true } });
    if (!sameItems(current, ids)) throw new BadRequestException('La lista cambió mientras la ordenabas. Vuelve a intentarlo.');
    await this.write(this.db.$executeRaw`UPDATE courses c SET position = o.at - 1 FROM unnest(${ids}::uuid[]) WITH ORDINALITY o(id, at) WHERE c.id = o.id`);
  }

  async addLesson(courseId: string, data: z.output<typeof LessonInput>) {
    const last = await this.db.lesson.aggregate({ where: { courseId }, _max: { position: true } });
    return this.write(this.db.lesson.create({ data: { ...data, courseId, position: (last._max.position ?? -1) + 1 } }));
  }
  updateLesson(id: string, data: z.output<typeof LessonInput>) { return this.write(this.db.lesson.update({ where: { id }, data })); }
  async removeLesson(id: string) { await this.write(this.db.lesson.delete({ where: { id } })); }

  async reorderLessons(courseId: string, ids: string[]) {
    const current = await this.db.lesson.findMany({ where: { courseId }, select: { id: true } });
    if (!sameItems(current, ids)) throw new BadRequestException('Envía todas las lecciones de la capacitación, una vez cada una');
    await this.write(this.db.$executeRaw`UPDATE lessons l SET position = o.at - 1 FROM unnest(${ids}::uuid[]) WITH ORDINALITY o(id, at) WHERE l.id = o.id AND l.course_id = ${courseId}::uuid`);
  }

  async imageUrls() {
    return (await this.db.course.findMany({ where: { coverUrl: { not: null } }, select: { coverUrl: true } })).map((c) => c.coverUrl!);
  }
  async replaceImages(urls: Map<string, string>) {
    const changed = await this.db.$executeRaw`UPDATE courses SET cover_url = ${JSON.stringify(Object.fromEntries(urls))}::jsonb ->> cover_url WHERE cover_url = ANY(${[...urls.keys()]}::text[])`;
    if (changed) await this.cache.invalidate('training');
  }

  private card({ lessons, ...course }: Prisma.CourseGetPayload<{ select: typeof COURSE }>): CourseCard {
    return {
      ...course,
      lessons: lessons.map(({ videoId, documentUrl, ...lesson }) => ({ ...lesson, kind: videoId ? 'video' : 'guide', thumbUrl: videoId ? this.media.thumbUrl(videoId) : null, hasDocument: documentUrl !== null })),
    };
  }

  /** La inicial es una sola: al marcar otra, la de antes pasa a ser opcional. */
  private onlyInitial<T>(initial: boolean | undefined, save: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    if (!initial) return save(this.db);
    return this.db.$transaction(async (tx) => {
      // De a una: a la vez, cada una espera la capacitación que tiene la otra y la base corta a una de las dos
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(4204)`;
      await tx.course.updateMany({ where: { initial: true }, data: { initial: false } });
      return save(tx);
    });
  }

  private async write<T>(operation: Promise<T>): Promise<T> {
    const result = await operation;
    await this.cache.invalidate('training');
    return result;
  }
}
