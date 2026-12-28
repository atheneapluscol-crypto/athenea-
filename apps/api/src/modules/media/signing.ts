import { sha256 } from '../../platform/text.js';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isYouTube = (videoId: string) => !UUID.test(videoId);
/** Sin cookies de seguimiento hasta que alguien le da reproducir. */
export const youTubeEmbedUrl = (videoId: string) => `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`;

/** Enlace de reproducción de Bunny Stream con vencimiento: copiarlo y compartirlo deja de servir. */
export function bunnyEmbedUrl(libraryId: string, tokenKey: string, videoId: string, expiresAt: number): string {
  const token = sha256(`${tokenKey}${videoId}${expiresAt}`);
  return `https://iframe.mediadelivery.net/embed/${libraryId}/${videoId}?token=${token}&expires=${expiresAt}`;
}
