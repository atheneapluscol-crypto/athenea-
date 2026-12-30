import { createRequire } from 'node:module';
import type { FastifyRateLimitOptions, FastifyRateLimitStore, FastifyRateLimitStoreCtor } from '@fastify/rate-limit';
import type { Redis } from 'ioredis';

const load = createRequire(import.meta.url);
type Counter = Pick<FastifyRateLimitStore, 'incr' | 'child'>;
const Shared = load('@fastify/rate-limit/store/RedisStore.js') as new (keep: boolean, grow: boolean, redis: Redis) => Counter;
const Own = load('@fastify/rate-limit/store/LocalStore.js') as new (keep: boolean, grow: boolean) => Counter;

/** Entre todas las copias se lleva una sola cuenta, en Redis. Si no contesta, cada una sigue con la suya, desde cero: probar códigos nunca queda sin freno, y el dueño puede entrar aunque Redis esté caído. */
class Counting implements Counter {
  constructor(private readonly shared: Counter, private readonly own: Counter) {}
  incr(...[key, done, window, max]: Parameters<Counter['incr']>) {
    this.shared.incr(key, (error, result) => { if (error) this.own.incr(key, done, window, max); else done(null, result); }, window, max);
  }
  child(route: Parameters<Counter['child']>[0]) { return new Counting(this.shared.child(route), this.own.child(route)); }
}
export const countIn = (redis: Redis) => class extends Counting {
  constructor(_: FastifyRateLimitOptions) { super(new Shared(false, false, redis), new Own(false, false)); }
} as FastifyRateLimitStoreCtor;
