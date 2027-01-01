import { createHmac } from 'node:crypto';
import { Readable } from 'node:stream';
import type { ReadableStream as WebStream } from 'node:stream/web';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { z } from 'zod';
import { CONFIG, type ConfigValues } from '../../platform/config.js';

export const linked = (config: ConfigValues) => !!(config.BOT_KEY && config.BOT_URL);
/** Una hoja con toda la base de Dropi no llega a esto. Más grande no es una hoja: se corta. */
const MOST_BYTES = 120 * 1024 * 1024, ANSWER_MS = 15_000, STATE_MS = 60_000, FILE_MS = 50_000;
const State = z.object({ existencias: z.record(z.string(), z.coerce.number()), retirados: z.array(z.string()), visto: z.coerce.date().nullish() });

/** El camino hacia el bot de Dropi: cada mensaje va firmado con la llave que comparten. */
@Injectable()
export class BotService {
  private readonly log = new Logger(BotService.name);
  constructor(@Inject(CONFIG) private readonly config: ConfigValues) {}

  private async post(path: string, content: unknown, ms: number) {
    const { BOT_KEY: key, BOT_URL: url } = this.config;
    if (!key || !url) throw new ServiceUnavailableException('El bot de Dropi todavía no está conectado con el panel.');
    const body = JSON.stringify(content);
    const res = await fetch(url + path, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(ms), body, headers: { 'content-type': 'application/json', 'x-hub-signature-256': `sha256=${createHmac('sha256', key).update(body).digest('hex')}` } })
      .catch((error: Error) => { this.log.error(`${path}: ${error.message}`); return null; });
    if (!res?.ok) { if (res) { this.log.error(`${path}: ${res.status}`); await res.body?.cancel(); } throw new ServiceUnavailableException('El bot no contesta ahora mismo. Intenta otra vez en un momento.'); }
    return res;
  }

  /** Lo que alguien escribió o tocó. La respuesta llega después, por `/bot/mensaje`. */
  async say(userId: string, id: string, text: string, option?: string) { await (await this.post('/panel', { de: `panel-${userId}`, id, texto: text, boton: option ?? '' }, ANSWER_MS)).body?.cancel(); }

  /** Cómo está cada código en Dropi ahora. De los que no salen en ninguna de las dos partes no se sabe nada. */
  async state(skus: string[]) {
    const read = State.safeParse(await (await this.post('/panel-estado', { skus }, STATE_MS)).json().catch(() => null));
    if (!read.success) { this.log.error('/panel-estado: respuesta que no se entiende'); throw new ServiceUnavailableException('El bot contestó algo que no entiendo. Intenta otra vez en un momento.'); }
    return { stock: read.data.existencias, gone: read.data.retirados, seenAt: read.data.visto ?? null };
  }

  /** Trae la hoja apenas avisa: el enlace dura unos minutos. Solo del bot, aunque el mensaje diga otra dirección. */
  async file(link: string): Promise<{ content: Buffer; size: number } | null> {
    const from = URL.parse(link);
    if (!from || from.origin !== this.config.BOT_URL) { this.log.error('La hoja no viene del bot'); return null; }
    for (let i = 0; i < 2; i++) {
      try {
        const res = await fetch(from, { redirect: 'error', signal: AbortSignal.timeout(FILE_MS) });
        if (!res.ok || !res.body) throw new Error(String(res.status));
        let size = 0; const parts: Buffer[] = [];
        await pipeline(Readable.fromWeb(res.body as WebStream), async function* (source: AsyncIterable<Buffer>) { for await (const part of source) { size += part.length; if (size > MOST_BYTES) throw new Error('Pesa demasiado'); yield part; } }, createGzip(), async (source: AsyncIterable<Buffer>) => { for await (const part of source) parts.push(part); });
        return { content: Buffer.concat(parts), size };
      } catch (error) { this.log.error(`La hoja no llegó: ${(error as Error).message}`); }
    }
    return null;
  }
}
