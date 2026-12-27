import type { NotifyWeb } from './cache.service.js';

/** Avisa a cada copia de la web, sin hacer esperar a quien guarda. La que no responda se pone al día sola en unos minutos. */
export function createNotifyWeb(webUrls: string[], key: string | undefined): NotifyWeb | undefined {
  if (!webUrls.length || !key) return undefined;
  return (space) => {
    for (const web of webUrls) {
      const url = new URL(`/actualizar?que=${space}`, web);
      void fetch(url, { method: 'POST', headers: { 'x-web-key': key }, signal: AbortSignal.timeout(3000) }).catch(() => undefined);
    }
  };
}
