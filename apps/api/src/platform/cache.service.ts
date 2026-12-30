import { statSync } from 'node:fs';
import { Inject, Injectable, Optional } from '@nestjs/common';
import type { Redis } from 'ioredis';

export const REDIS = Symbol('REDIS');
type Store = Pick<Redis, 'get' | 'set' | 'incr' | 'zadd' | 'zrangebyscore'>;
export type CacheSpace = 'catalog' | 'training';
export const VERSION_KEYS = (['catalog', 'training'] satisfies CacheSpace[]).map((space) => `v:${space}`);
export const NOTIFY_WEB = Symbol('NOTIFY_WEB');
export type NotifyWeb = (tags: string[]) => void;
/** Qué cambió y cuándo, para la web. Uno por producto o categoría que alguna vez se tocó: no crece sin fin. */
export const CHANGES = 'cambios';
/** Un aviso con más nombres que estos sale más caro que rehacerlo todo. */
const MAX_TAGS = 300;
/** Fecha de compilación de este archivo: igual en todas las copias de una misma versión, distinta en la siguiente. */
export const CACHE_BUILD = Symbol('CACHE_BUILD');
const BUILD = Math.trunc(statSync(new URL(import.meta.url)).mtimeMs).toString(36);

/** Cada cuánto se pregunta a Redis si otra copia de la API cambió algo. Lo que cambia esta copia se sabe al instante. */
const VERSION_MS = 500;
/** Con la base lenta, cuánto se espera antes de entregar la última respuesta buena. */
const PATIENCE_MS = 1_000;
const MEMORY_BYTES = 48 * 1024 * 1024;

interface Entry { body: string; /** Ninguna: algo cambió desde entonces. */ version: string | undefined; until: number }
interface Options {
  ttlSeconds?: number;
  /** Solo en la memoria de este proceso: para lo que cualquiera puede inventar, como una búsqueda. */
  local?: boolean;
  /** Si solo venció y nadie cambió nada, cuánto se espera la nueva antes de entregar la que había. Nada: llega para el siguiente. */
  patienceMs?: number;
}

/**
 * Guarda respuestas ya serializadas: primero en la memoria del proceso, luego en Redis. Cada espacio tiene una
 * versión: invalidar es incrementarla. Lo que venció sin que nada cambiara se entrega y se rehace detrás. La versión se lee ANTES de consultar la base, así una lectura vieja nunca
 * queda guardada bajo la versión nueva. Sin Redis se sigue desde la memoria y la base; sin base, con la última
 * respuesta buena. Cada compilación guarda aparte: una API recién publicada nunca entrega la forma anterior.
 */
@Injectable()
export class CacheService {
  private readonly inFlight = new Map<string, Promise<string>>();
  /** En orden de uso: la primera es la que hace más tiempo nadie pide. */
  private readonly memory = new Map<string, Entry>();
  private bytes = 0;
  /** Cuántas veces ha cambiado cada espacio en esta copia: lo que se empezó a leer antes de un cambio no se guarda después de él. */
  private readonly turns = new Map<CacheSpace, number>();
  private readonly versions = new Map<CacheSpace, { value: Promise<string | undefined>; at: number }>();
  constructor(
    @Inject(REDIS) private readonly redis: Store,
    @Optional() @Inject(NOTIFY_WEB) private readonly notifyWeb?: NotifyWeb,
    @Optional() @Inject(CACHE_BUILD) private readonly build: string = BUILD,
  ) {}

  async json(space: CacheSpace, key: string, load: () => Promise<unknown>, { ttlSeconds = 60, local = false, patienceMs = 0 }: Options = {}): Promise<string> {
    const known = await this.version(space), turn = this.turns.get(space);
    const version = known ?? 'sin-redis', id = `${space}:${key}`;
    const kept = this.memory.get(id);
    if (kept) { this.memory.delete(id); this.memory.set(id, kept); }
    if (kept && kept.version === version && kept.until > Date.now()) return kept.body;
    const fresh = this.once(`${version}:${turn}:${id}`, async () => {
      const shared = !local && known !== undefined, fullKey = `c:${this.build}:${space}:${version}:${key}`;
      const hit = shared ? await this.redis.get(fullKey).catch(() => null) : null;
      const body = hit ?? JSON.stringify(await load());
      if (shared && hit === null) await this.redis.set(fullKey, body, 'EX', ttlSeconds).catch(() => undefined);
      if (this.turns.get(space) === turn) this.keep(id, { body, version, until: Date.now() + ttlSeconds * 1000 });
      return body;
    });
    // Sin Redis no se sabe si otra copia cambió algo: ahí el vencimiento sí obliga a preguntar
    return kept ? this.orLast(fresh, kept.body, id, known !== undefined && kept.version === known ? patienceMs : PATIENCE_MS) : fresh;
  }

  /** `tags`: qué páginas de la web cambian. Sin eso, todas las del espacio. */
  async invalidate(space: CacheSpace, tags: string[] = [space]): Promise<void> {
    // Si Redis no responde, el TTL de 60 s acota lo desactualizado en las otras copias; en esta se olvida ya
    const value = await this.redis.incr(`v:${space}`).then(String, () => undefined);
    this.turns.set(space, (this.turns.get(space) ?? 0) + 1);
    for (const [id, entry] of this.memory) if (id.startsWith(`${space}:`)) Object.assign(entry, { until: 0, version: undefined });
    this.versions.set(space, { value: Promise.resolve(value), at: Date.now() });
    if (!tags.length) return;
    const names = tags.length > MAX_TAGS ? [space] : tags;
    // Otra copia de la API pudo contestarle a la web justo antes de enterarse: lo hecho hasta que lo sepan todas también se rehace
    const at = Date.now() + VERSION_MS * 2;
    // Se anota además del aviso: la web que estaba apagada lo lee al volver
    await this.redis.zadd(CHANGES, ...names.flatMap((name) => [at, name])).catch(() => undefined);
    this.notifyWeb?.(names);
    setTimeout(() => this.notifyWeb?.(names), VERSION_MS * 2).unref();
  }

  /** Lo que cambió desde ese momento. `inicio` es de cuándo son estas notas: lo guardado antes no tiene quién responda por él. */
  async changes(since: number): Promise<{ now: number; changes: [tag: string, at: number][] }> {
    const now = Date.now();
    await this.redis.zadd(CHANGES, 'NX', now, 'inicio');
    const rows = await this.redis.zrangebyscore(CHANGES, since, '+inf', 'WITHSCORES');
    return { now, changes: Array.from({ length: rows.length / 2 }, (_, i) => [rows[i * 2]!, Number(rows[i * 2 + 1])]) };
  }

  private version(space: CacheSpace): Promise<string | undefined> {
    const current = this.versions.get(space);
    if (current && Date.now() - current.at < VERSION_MS) return current.value;
    const value = this.redis.get(`v:${space}`).then((v) => v ?? '0', () => undefined);
    this.versions.set(space, { value, at: Date.now() });
    return value;
  }

  /** La nueva si llega a tiempo. Si la base falla o se demora, la última buena; un "no existe" sí se respeta. */
  private async orLast(fresh: Promise<string>, last: string, id: string, patienceMs: number): Promise<string> {
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<string>((resolve) => { timer = setTimeout(() => resolve(last), patienceMs); });
    const settled = fresh.catch((error: { getStatus?: () => number }) => {
      if ((error.getStatus?.() ?? 500) >= 500) return last;
      this.drop(id);
      throw error;
    });
    return Promise.race([settled, late]).finally(() => clearTimeout(timer));
  }

  private keep(id: string, entry: Entry) {
    this.drop(id);
    this.memory.set(id, entry); this.bytes += entry.body.length;
    for (const old of this.memory.keys()) { if (this.bytes <= MEMORY_BYTES) break; this.drop(old); }
  }
  private drop(id: string) {
    this.bytes -= this.memory.get(id)?.body.length ?? 0;
    this.memory.delete(id);
  }

  /** Muchas peticiones simultáneas por lo mismo hacen una sola consulta. */
  private once(key: string, run: () => Promise<string>): Promise<string> {
    const current = this.inFlight.get(key);
    if (current) return current;
    const promise = run().finally(() => this.inFlight.delete(key));
    // Si quien esperaba ya se fue con la respuesta anterior, el fallo no debe tumbar el proceso
    promise.catch(() => undefined);
    this.inFlight.set(key, promise);
    return promise;
  }
}
