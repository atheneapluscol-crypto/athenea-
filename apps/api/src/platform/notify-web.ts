import type { NotifyWeb } from './cache.service.js';

/** Avisa sin hacer esperar a quien guarda. Si la web no responde, sus páginas se renuevan solas en alrededor de un minuto. */
export function createNotifyWeb(webUrl: string | undefined, key: string | undefined, send: typeof fetch = fetch): NotifyWeb | undefined {
  if (!webUrl || !key) return undefined;
  return (space) => {
    const url = new URL(`/actualizar?que=${space}`, webUrl);
    void send(url, { method: 'POST', headers: { 'x-web-key': key }, signal: AbortSignal.timeout(3000) }).catch(() => undefined);
  };
}
