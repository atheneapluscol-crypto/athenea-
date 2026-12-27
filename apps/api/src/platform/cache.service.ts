import { statSync } from 'node:fs';
import { Inject, Injectable, Optional } from '@nestjs/common';
import type { Redis } from 'ioredis';

export const REDIS = Symbol('REDIS');
type Store = Pick<Redis, 'get' | 'set' | 'incr'>;
export type CacheSpace = 'catalog' | 'site' | 'training';
export const NOTIFY_WEB = Symbol('NOTIFY_WEB');
export type NotifyWeb = (space: CacheSpace) => void;
/** Fecha de compilación de este archivo: igual en todas las copias de una misma versión, distinta en la siguiente. */
export const CACHE_BUILD = Symbol('CACHE_BUILD');
const BUILD = Math.trunc(statSync(new URL(import.meta.url)).mtimeMs).toString(36);

/**
 * Guarda respuestas ya serializadas. Cada espacio tiene una versión: invalidar es
 * incrementarla. La versión se lee ANTES de consultar la base, así una lectura vieja
 * nunca queda guardada bajo la versión nueva. Si Redis cae, se responde desde la base.
 * Cada compilación guarda aparte: una API recién publicada nunca entrega respuestas con la forma anterior.
 */
@Injectable()
export class CacheService {
  private readonly inFlight = new Map<string, Promise<string>>();
  constructor(
    @Inject(REDIS) private readonly redis: Store,
    @Optional() @Inject(NOTIFY_WEB) private readonly notifyWeb?: NotifyWeb,
    @Optional() @Inject(CACHE_BUILD) private readonly build: string = BUILD,
  ) {}

  async json(space: CacheSpace, key: string, load: () => Promise<unknown>, ttlSeconds = 60): Promise<string> {
    const version = await this.redis.get(`v:${space}`).catch(() => undefined);
    if (version === undefined) return this.once(`down:${space}:${key}`, async () => JSON.stringify(await load()));
    const fullKey = `c:${this.build}:${space}:${version ?? 0}:${key}`;
    const hit = await this.redis.get(fullKey).catch(() => null);
    if (hit !== null) return hit;
    return this.once(fullKey, async () => {
      const body = JSON.stringify(await load());
      await this.redis.set(fullKey, body, 'EX', ttlSeconds).catch(() => undefined);
      return body;
    });
  }

  async invalidate(space: CacheSpace): Promise<void> {
    // Si Redis no responde, el TTL de 60 s acota lo desactualizado
    await this.redis.incr(`v:${space}`).catch(() => undefined);
    this.notifyWeb?.(space);
  }

  /** Muchas peticiones simultáneas por lo mismo hacen una sola consulta. */
  private once(key: string, run: () => Promise<string>): Promise<string> {
    const current = this.inFlight.get(key);
    if (current) return current;
    const promise = run().finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, promise);
    return promise;
  }
}
