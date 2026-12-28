import type { NotifyWeb } from './cache.service.js';

/** Avisa a cada copia de la web, sin hacer esperar a quien guarda. La que no responda lo lee en las notas al volver. */
export function createNotifyWeb(webUrls: string[], key: string | undefined): NotifyWeb | undefined {
  if (!webUrls.length || !key) return undefined;
  return (tags) => {
    for (const web of webUrls) {
      void fetch(new URL('/actualizar', web), { method: 'POST', headers: { 'x-web-key': key }, body: JSON.stringify(tags), signal: AbortSignal.timeout(3000) }).catch(() => undefined);
    }
  };
}
