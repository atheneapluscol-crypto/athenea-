import type { CourseCard, LessonCard } from '@athenea/contracts';
import { isVideoId } from '@athenea/contracts/navegador';
import { duration, spans } from './copy';
import { plural } from './format';

/** "2 videos, 1 guía, 23 min" */
export function courseMeta(lessons: Pick<LessonCard, 'kind' | 'durationSeconds'>[]): string {
  const videos = lessons.filter((l) => l.kind === 'video').length, guides = lessons.length - videos;
  const seconds = lessons.reduce((sum, l) => sum + l.durationSeconds, 0);
  return [videos > 0 && plural(videos, 'video', 'videos'), guides > 0 && plural(guides, 'guía', 'guías'), seconds > 0 && duration(seconds)].filter(Boolean).join(', ');
}

/** "Video, 3 min" */
export const lessonMeta = (l: Pick<LessonCard, 'kind' | 'hasDocument' | 'durationSeconds'> & Partial<Pick<LessonCard, 'guide'>>) =>
  [l.kind === 'video' ? 'Video' : l.guide ? 'Guía interactiva' : l.hasDocument ? 'Guía en PDF' : 'Guía', l.durationSeconds > 0 && duration(l.durationSeconds)].filter(Boolean).join(', ');

export const lessonPath = (course: Pick<CourseCard, 'slug'>, lesson: Pick<LessonCard, 'id'>) => `/capacitaciones/${course.slug}/${lesson.id}`;

/** La que ve quien quiere empezar a vender, si ya tiene contenido. Vive en /unirme; las demás son opcionales. */
export const joining = <T extends Pick<CourseCard, 'initial' | 'lessons'>>(courses: T[]) => courses.find((c) => c.initial && c.lessons.length);
export const optional = <T extends Pick<CourseCard, 'initial'>>(courses: T[]) => courses.filter((c) => !c.initial);
export const courseHome = (course: Pick<CourseCard, 'slug' | 'initial'>) => (course.initial ? '/unirme' : `/capacitaciones/${course.slug}`);

/** Anchos, en sextos, de las piezas que rodean una ficha alta de dos sextos y dos filas. Una sola pieza ocupa las dos filas. */
export const around = (count: number): ReturnType<typeof spans> => (count === 1 ? [4] : count === 2 ? [4, 4] : count === 3 ? [4, 2, 2] : count < 1 ? [] : [2, 2, 2, 2, ...spans(count - 4)]);

/** En tableta van de a dos: si las angostas son impares, la última quedaría con un hueco al lado y se ensancha. */
export const fills = (widths: ReturnType<typeof spans>, i: number) => i === widths.length - 1 && widths[i] === 2 && widths.filter((w) => w === 2).length % 2 === 1;

/** Lo que sigue después de una pieza: primero las que faltan y luego las que ya pasaron. */
export const upNext = <T>(items: T[], at: number, max: number): T[] => [...items.slice(at + 1), ...items.slice(0, at)].slice(0, max);

/** La portada grande de un video de YouTube. Las demás ya vienen a buen tamaño. */
export const posterUrl = (thumb: string | null) => thumb?.replace(/^(https:\/\/i\.ytimg\.com\/vi\/[\w-]+\/)hqdefault(?=\.jpg$)/, '$1maxresdefault') ?? null;

/** El mismo video, para que arranque apenas se abre. YouTube además debe aceptar que se le pregunte por dónde va. */
export function autoplay(url: string): string {
  const out = new URL(url), youtube = out.hostname.includes('youtube');
  out.searchParams.set('autoplay', youtube ? '1' : 'true');
  if (youtube) out.searchParams.set('enablejsapi', '1');
  return out.toString();
}

/** Saca el identificador de lo que se pegue: enlace o ID de Bunny, o cualquier enlace de YouTube. */
export function parseVideo(text: string): string | null {
  const bunny = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i.exec(text)?.[0].toLowerCase();
  const id = bunny ?? /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})(?![\w-])/.exec(text)?.[1] ?? '';
  return isVideoId(id) ? id : null;
}
export const videoLink = (id: string | null) => (id && /^[\w-]{11}$/.test(id) ? `https://youtu.be/${id}` : id ?? '');
