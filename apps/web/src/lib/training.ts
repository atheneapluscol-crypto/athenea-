import { VideoId, type LessonCard } from '@athenea/contracts';
import { duration } from './copy';
import { plural } from './format';

/** "2 videos, 1 guía, 23 min" */
export function courseMeta(lessons: Pick<LessonCard, 'kind' | 'durationSeconds'>[]): string {
  const videos = lessons.filter((l) => l.kind === 'video').length, guides = lessons.length - videos;
  const seconds = lessons.reduce((sum, l) => sum + l.durationSeconds, 0);
  return [videos > 0 && plural(videos, 'video', 'videos'), guides > 0 && plural(guides, 'guía', 'guías'), seconds > 0 && duration(seconds)].filter(Boolean).join(', ');
}

/** "Video, 3 min" */
export const lessonMeta = (l: Pick<LessonCard, 'kind' | 'hasDocument' | 'durationSeconds'>) =>
  [l.kind === 'video' ? 'Video' : l.hasDocument ? 'Guía en PDF' : 'Guía', l.durationSeconds > 0 && duration(l.durationSeconds)].filter(Boolean).join(', ');

/** La portada grande de un video de YouTube. Las demás ya vienen a buen tamaño. */
export const posterUrl = (thumb: string | null) => thumb?.replace(/^(https:\/\/i\.ytimg\.com\/vi\/[\w-]+\/)hqdefault(?=\.jpg$)/, '$1maxresdefault') ?? null;

/** El mismo video, para que arranque apenas se abre. */
export function autoplay(url: string): string {
  const out = new URL(url);
  out.searchParams.set('autoplay', out.hostname.includes('youtube') ? '1' : 'true');
  return out.toString();
}

/** Saca el identificador de lo que se pegue: enlace o ID de Bunny, o cualquier enlace de YouTube. */
export function parseVideo(text: string): string | null {
  const bunny = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i.exec(text)?.[0].toLowerCase();
  const id = bunny ?? /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})(?![\w-])/.exec(text)?.[1] ?? '';
  return VideoId.safeParse(id).success ? id : null;
}
export const videoLink = (id: string | null) => (id && /^[\w-]{11}$/.test(id) ? `https://youtu.be/${id}` : id ?? '');
