import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { CourseStats, SurveyAnswer, SurveyQuestion, SurveyResults, TrainingStats, VisitInput } from '@athenea/contracts';
import type { z } from 'zod';
import { CacheService } from '../../platform/cache.service.js';
import { PrismaService } from '../../platform/prisma.service.js';

const TEXTS = 50;
type Tally = { id: string; people: number; finished: number };

/** Deja solo lo que responde a las preguntas de hoy: la página pudo abrirse antes de un cambio. */
export function validAnswers(survey: SurveyQuestion[], given: Record<string, string | number>): Record<string, string | number> {
  return Object.fromEntries(survey.flatMap((q) => {
    const value = Object.hasOwn(given, q.id) ? given[q.id]! : undefined;
    const fits = q.kind === 'scale' ? typeof value === 'number' : typeof value === 'string' && value !== '' && (q.kind === 'text' || q.options.includes(value));
    return fits ? [[q.id, value!]] : [];
  }));
}

/** Cuántas personas ven las capacitaciones y qué opinan. No se guarda quiénes son. */
@Injectable()
export class ProgressService {
  constructor(private readonly db: PrismaService, private readonly cache: CacheService) {}

  /** Una fila por persona y pieza, por muchas veces que la abra. De algo borrado o sin publicar no cuenta nada, y tampoco es un error. */
  async visit(lessonId: string, { visitor, done }: z.output<typeof VisitInput>) {
    await this.db.$executeRaw`
      INSERT INTO lesson_views (lesson_id, visitor_id, finished_at)
      SELECT l.id, ${visitor}::uuid, CASE WHEN ${done} THEN now() END FROM lessons l JOIN courses c ON c.id = l.course_id WHERE l.id = ${lessonId}::uuid AND c.published
      ON CONFLICT (lesson_id, visitor_id) DO UPDATE SET finished_at = EXCLUDED.finished_at WHERE lesson_views.finished_at IS NULL AND EXCLUDED.finished_at IS NOT NULL`;
  }

  async answer(courseId: string, { visitor, answers }: z.output<typeof SurveyAnswer>) {
    const course = await this.db.course.findFirst({ where: { id: courseId, published: true }, select: { survey: true } });
    if (!course) throw new NotFoundException('Capacitación no encontrada');
    const valid = validAnswers(course.survey as SurveyQuestion[], answers);
    if (!Object.keys(valid).length) throw new BadRequestException('La encuesta cambió. Recarga la página para responderla.');
    await this.db.surveyAnswer.upsert({
      where: { courseId_visitorId: { courseId, visitorId: visitor } }, create: { courseId, visitorId: visitor, answers: valid }, update: { answers: valid, createdAt: new Date() },
    });
  }

  /** Si este navegador terminó todas las piezas de la capacitación inicial. */
  async trained(visitor?: string): Promise<boolean> {
    if (!visitor) return false;
    const lessons = await this.db.lesson.findMany({ where: { course: { initial: true, published: true } }, select: { _count: { select: { views: { where: { visitorId: visitor, finishedAt: { not: null } } } } } } });
    return lessons.length > 0 && lessons.every((l) => l._count.views > 0);
  }

  // ---- Administración ----
  /** Siempre se cuenta de nuevo. Con cientos de miles de personas contar toma un segundo: ahí se entrega la cuenta anterior, y la nueva llega en la siguiente. */
  async stats() { return JSON.parse(await this.cache.json('training', 'stats', () => this.count(), { local: true, ttlSeconds: 0, patienceMs: 250 })) as TrainingStats; }

  private async count(): Promise<TrainingStats> {
    const [courses, all, byCourse, byLesson, answers, scores] = await Promise.all([
      this.db.course.findMany({ select: { id: true, survey: true, lessons: { select: { id: true } } } }),
      this.db.$queryRaw<{ people: number }[]>`SELECT count(*)::int AS people FROM (SELECT FROM lesson_views GROUP BY visitor_id) once`,
      this.db.$queryRaw<(Tally & { recent: number })[]>`
        SELECT course_id AS id, count(*)::int AS people, (count(*) FILTER (WHERE since > now() - interval '30 days'))::int AS recent,
          (count(*) FILTER (WHERE done = total))::int AS finished
        FROM (
          SELECT l.course_id, l.total, min(v.opened_at) AS since, count(v.finished_at) AS done
          FROM lesson_views v JOIN (SELECT id, course_id, count(*) OVER (PARTITION BY course_id) AS total FROM lessons) l ON l.id = v.lesson_id GROUP BY 1, 2, v.visitor_id) seen
        GROUP BY 1`,
      this.db.$queryRaw<Tally[]>`SELECT lesson_id AS id, count(*)::int AS people, count(finished_at)::int AS finished FROM lesson_views GROUP BY 1`,
      this.db.surveyAnswer.groupBy({ by: ['courseId'], _count: true }),
      this.db.$queryRaw<{ id: string; question: string; score: number }[]>`
        SELECT a.course_id AS id, e.key AS question, avg((e.value #>> '{}')::numeric)::float AS score
        FROM survey_answers a CROSS JOIN LATERAL jsonb_each(a.answers) e WHERE jsonb_typeof(e.value) = 'number' GROUP BY 1, 2`,
    ]);
    const lessons = new Map(byLesson.map((l) => [l.id, l])), seen = new Map(byCourse.map((c) => [c.id, c]));
    return {
      people: all[0]!.people,
      courses: Object.fromEntries(courses.map((c): [string, CourseStats] => {
        const { people = 0, finished = 0, recent = 0 } = seen.get(c.id) ?? {};
        const scale = (c.survey as SurveyQuestion[]).find((q) => q.kind === 'scale')?.id;
        return [c.id, {
          people, finished, recent, answers: answers.find((a) => a.courseId === c.id)?._count ?? 0, score: scores.find((a) => a.id === c.id && a.question === scale)?.score ?? null,
          lessons: Object.fromEntries(c.lessons.map(({ id }) => [id, { people: lessons.get(id)?.people ?? 0, finished: lessons.get(id)?.finished ?? 0 }])),
        }];
      })),
    };
  }

  /** De cada pregunta de hoy. Lo respondido a una pregunta que ya se quitó se conserva, pero no se muestra. */
  async results(courseId: string): Promise<SurveyResults> {
    const course = await this.db.course.findUnique({ where: { id: courseId }, select: { survey: true } });
    if (!course) throw new NotFoundException('Capacitación no encontrada');
    const survey = course.survey as SurveyQuestion[], written = survey.filter((q) => q.kind === 'text').map((q) => q.id);
    const [total, counts, texts] = await Promise.all([
      this.db.surveyAnswer.count({ where: { courseId } }),
      this.db.$queryRaw<{ question: string; value: string | null; people: number }[]>`
        SELECT e.key AS question, CASE WHEN e.key = ANY(${written}::text[]) THEN NULL ELSE e.value #>> '{}' END AS value, count(*)::int AS people
        FROM survey_answers a CROSS JOIN LATERAL jsonb_each(a.answers) e WHERE a.course_id = ${courseId}::uuid GROUP BY 1, 2`,
      Promise.all(written.map((id) => this.db.$queryRaw<{ text: string; at: Date }[]>`
        SELECT answers ->> ${id} AS text, created_at AS at FROM survey_answers WHERE course_id = ${courseId}::uuid AND answers ? ${id} ORDER BY created_at DESC LIMIT ${TEXTS}`)),
    ]);
    return {
      total,
      questions: Object.fromEntries(survey.map((q) => {
        const own = counts.filter((c) => c.question === q.id);
        return [q.id, {
          counts: Object.fromEntries(own.flatMap((c) => (c.value === null ? [] : [[c.value, c.people]]))), written: own.find((c) => c.value === null)?.people ?? 0,
          texts: (texts[written.indexOf(q.id)] ?? []).map(({ text, at }) => ({ text, at: at.toISOString() })),
        }];
      })),
    };
  }
}
