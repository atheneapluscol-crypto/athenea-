import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { LivePeer, Spot } from '@athenea/contracts';
import type { Redis } from 'ioredis';
import { REDIS } from './cache.service.js';

/** Lo que las copias de la API se cuentan entre sí. */
export type LiveNews =
  /** Quiénes están conectados a esa copia. Sin `peers`, pide que las demás digan lo suyo. */
  | { t: 'roster'; peers?: LivePeer[] }
  | { t: 'move'; conn: string; path: string; spot: Spot | null; touch: boolean }
  | { t: 'changed'; path: string; by: string; conn: string | null }
  /** A esa persona se le acabó la sesión: se le cambió el código o se quitó. */
  | { t: 'kick'; userId: string }
  /** Le llegó algo a su conversación con el asistente. */
  | { t: 'said'; userId: string }
  /** Cambió una conversación o pedido en el chat de soporte. */
  | { t: 'support'; threadId?: string };
type Listener = (news: LiveNews, from: string) => void;

/** Cada noticia se entrega aquí mismo y, por Redis, a las demás copias. Sin Redis, cada copia sigue con los suyos. */
@Injectable()
export class LiveBus implements OnModuleDestroy {
  readonly self = randomUUID();
  /** Los avisos de Redis cruzan de una base a otra: el número los separa. */
  private readonly channel: string;
  private readonly log = new Logger(LiveBus.name);
  private readonly listeners = new Set<Listener>();
  private ear?: Redis;
  constructor(@Inject(REDIS) private readonly redis: Redis) { this.channel = `athenea:en-vivo:${redis.options.db ?? 0}`; }

  /** Quien escucha necesita su propia conexión; esta sí insiste hasta volver, y al volver se suscribe otra vez sola. */
  on(listener: Listener) {
    this.listeners.add(listener);
    if (this.ear) return;
    this.ear = this.redis.duplicate({ commandTimeout: undefined, maxRetriesPerRequest: null, enableOfflineQueue: true });
    this.ear.on('error', () => undefined);
    this.ear.on('message', (_: string, text: string) => {
      const { from, news } = JSON.parse(text) as { from: string; news: LiveNews };
      if (from !== this.self) this.deliver(news, from);
    });
    void this.ear.subscribe(this.channel).catch((error) => this.log.warn(error));
  }
  onModuleDestroy() { this.ear?.disconnect(); }

  emit(news: LiveNews) {
    this.deliver(news, this.self);
    void this.redis.publish(this.channel, JSON.stringify({ from: this.self, news })).catch(() => undefined);
  }
  private deliver(news: LiveNews, from: string) { for (const listener of this.listeners) listener(news, from); }
}
