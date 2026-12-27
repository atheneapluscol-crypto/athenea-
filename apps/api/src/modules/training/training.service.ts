import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { CourseInput, LessonInput } from '@athenea/contracts';
import type { z } from 'zod';
import { CacheService } from '../../platform/cache.service.js';
import { PrismaService } from '../../platform/prisma.service.js';
import { slugify } from '../../platform/text.js';
import { MediaService } from '../media/index.js';

const LESSON_ORDER = [{ position: 'asc' as const }, { id: 'asc' as const }];

@Injectable()
export class TrainingService {
  constructor(private readonly db: PrismaService, private readonly cache: CacheService, private readonly media: MediaService) {}

  coursesJson() {
    return this.cache.json('training', 'list', async () => {
      const [courses, durations] = await Promise.all([
        this.db.course.findMany({
          where: { published: true }, orderBy: [{ position: 'asc' }, { id: 'asc' }],
          select: { id: true, slug: true, title: true, description: true, coverUrl: true, _count: { select: { lessons: true } } },
        }),
        this.db.lesson.groupBy({ by: ['courseId'], where: { course: { published: true } }, _sum: { durationSeconds: true } }),
      ]);
      const seconds = new Map(durations.map((d) => [d.courseId, d._sum.durationSeconds ?? 0]));
      return courses.map(({ _count, ...c }) => ({ ...c, lessonCount: _count.lessons, durationSeconds: seconds.get(c.id) ?? 0 }));
    });
  }

  /** Temario público: títulos y resúmenes, nunca el contenido ni el video. */
  courseJson(slug: string) {
    return this.cache.json('training', `course:${slug}`, async () => {
      const course = await this.db.course.findFirst({
        where: { slug, published: true },
        select: {
          id: true, slug: true, title: true, description: true, coverUrl: true,
          lessons: { orderBy: LESSON_ORDER, select: { id: true, title: true, summary: true, durationSeconds: true } },
        },
      });
      if (!course) throw new NotFoundException('Capacitación no encontrada');
      return course;
    });
  }

  async lesson(userId: string, id: string) {
    const lesson = await this.db.lesson.findFirst({
      where: { id, course: { published: true } },
      include: { progress: { where: { userId }, select: { completedAt: true } } },
    });
    if (!lesson) throw new NotFoundException('Lección no encontrada');
    const { videoId, progress, position: _, ...rest } = lesson;
    return { ...rest, videoUrl: videoId ? this.media.playbackUrl(videoId) : null, completed: progress.length > 0 };
  }

  async setCompleted(userId: string, lessonId: string, completed: boolean) {
    if (!completed) return void (await this.db.lessonProgress.deleteMany({ where: { userId, lessonId } }));
    const visible = await this.db.lesson.count({ where: { id: lessonId, course: { published: true } } });
    if (!visible) throw new NotFoundException('Lección no encontrada');
    await this.db.lessonProgress.createMany({ data: { userId, lessonId }, skipDuplicates: true });
  }

  async progress(userId: string) {
    const rows = await this.db.lessonProgress.findMany({
      where: { userId, lesson: { course: { published: true } } }, select: { lessonId: true, lesson: { select: { courseId: true } } },
    });
    return [...Map.groupBy(rows, (r) => r.lesson.courseId)].map(([courseId, r]) => ({ courseId, lessonIds: r.map((x) => x.lessonId) }));
  }

  // ---- Administración ----
  adminList() {
    return this.db.course.findMany({
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
      include: { lessons: { orderBy: LESSON_ORDER, include: { _count: { select: { progress: true } } } } },
    });
  }
  createCourse({ slug, ...data }: z.output<typeof CourseInput>) {
    return this.write(this.db.course.create({ data: { ...data, slug: slug ?? slugify(data.title) } }));
  }
  updateCourse(id: string, data: z.output<typeof CourseInput>) { return this.write(this.db.course.update({ where: { id }, data })); }
  async removeCourse(id: string) { await this.write(this.db.course.delete({ where: { id } })); }

  async addLesson(courseId: string, data: z.output<typeof LessonInput>) {
    const last = await this.db.lesson.aggregate({ where: { courseId }, _max: { position: true } });
    return this.write(this.db.lesson.create({ data: { ...data, courseId, position: (last._max.position ?? -1) + 1 } }));
  }
  updateLesson(id: string, data: z.output<typeof LessonInput>) { return this.write(this.db.lesson.update({ where: { id }, data })); }
  async removeLesson(id: string) { await this.write(this.db.lesson.delete({ where: { id } })); }

  async reorderLessons(courseId: string, ids: string[]) {
    const current = await this.db.lesson.findMany({ where: { courseId }, select: { id: true } });
    if (current.length !== ids.length || !current.every((l) => ids.includes(l.id))) throw new BadRequestException('Envía todas las lecciones de la capacitación, una vez cada una');
    await this.write(this.db.$transaction(ids.map((id, position) => this.db.lesson.update({ where: { id }, data: { position } }))));
  }

  private async write<T>(operation: Promise<T>): Promise<T> {
    const result = await operation;
    await this.cache.invalidate('training');
    return result;
  }
}
