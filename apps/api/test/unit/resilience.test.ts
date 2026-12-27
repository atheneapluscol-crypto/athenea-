import { createServer, type AddressInfo, type Socket } from 'node:net';
import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CacheService } from '../../src/platform/cache.service.js';
import { createRedis } from '../../src/platform/redis.js';

type Store = ConstructorParameters<typeof CacheService>[0];
function fakeRedis() {
  const data = new Map<string, string>();
  return { data, get: vi.fn(async (k: string) => data.get(k) ?? null), set: vi.fn(async (k: string, v: string) => { data.set(k, v); return 'OK' as const; }), incr: vi.fn(async (k: string) => { const n = Number(data.get(k) ?? 0) + 1; data.set(k, String(n)); return n; }) };
}
const make = (redis = fakeRedis()) => ({ redis, cache: new CacheService(redis as unknown as Store) });

describe('la API cuando algo falla', () => {
  it('lo repetido sale de la memoria, sin ir a Redis cada vez', async () => {
    const { redis, cache } = make();
    for (let i = 0; i < 100; i++) await cache.json('catalog', 'k', async () => 1);
    expect(redis.get).toHaveBeenCalledTimes(2);
  });
  it('con la base caída entrega la última respuesta buena', async () => {
    const { cache } = make();
    await cache.json('catalog', 'k', async () => 'buena');
    await cache.invalidate('catalog');
    expect(await cache.json('catalog', 'k', async () => { throw new Error('sin base'); })).toBe('"buena"');
  });
  it('con la base lenta no espera más de un segundo, y la nueva queda lista para el siguiente', async () => {
    const { cache } = make();
    await cache.json('catalog', 'k', async () => 'buena');
    await cache.invalidate('catalog');
    let release!: (v: string) => void;
    const start = Date.now();
    expect(await cache.json('catalog', 'k', () => new Promise((r) => { release = r; }))).toBe('"buena"');
    expect(Date.now() - start).toBeLessThan(1_300);
    release('nueva');
    await vi.waitFor(async () => expect(await cache.json('catalog', 'k', async () => 'otra')).toBe('"nueva"'));
  });
  it('lo que se borró no revive con la última respuesta buena', async () => {
    const { cache } = make();
    await cache.json('catalog', 'k', async () => 'producto');
    await cache.invalidate('catalog');
    const gone = async () => { throw new NotFoundException(); };
    await expect(cache.json('catalog', 'k', gone)).rejects.toThrow(NotFoundException);
    await expect(cache.json('catalog', 'k', async () => { throw new Error('sin base'); })).rejects.toThrow('sin base');
  });
  it('lo que inventa un visitante no llega a Redis, y en memoria tiene tope', async () => {
    const { redis, cache } = make();
    const big = 'x'.repeat(1024 * 1024);
    for (let i = 0; i < 60; i++) await cache.json('catalog', `busqueda-${i}`, async () => big, { local: true });
    expect(redis.set).not.toHaveBeenCalled();
    const { memory, bytes } = cache as unknown as { memory: Map<string, unknown>; bytes: number };
    expect(memory.size).toBeLessThan(49);
    expect(bytes).toBeLessThanOrEqual(48 * 1024 * 1024);
  });
  it('un cambio se avisa dos veces a la web: al instante y cuando ya lo saben todas las copias', async () => {
    vi.useFakeTimers();
    try {
      const notify = vi.fn();
      await new CacheService(fakeRedis() as unknown as Store, notify).invalidate('site');
      expect(notify).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(1_000);
      expect(notify).toHaveBeenCalledTimes(2);
    } finally { vi.useRealTimers(); }
  });
});

describe('un Redis que acepta y no contesta', () => {
  it('cuesta una sola espera, y al volver se usa de nuevo', async () => {
    let silent = false; const sockets = new Set<Socket>();
    const server = createServer((s) => { sockets.add(s); s.on('error', () => undefined); s.on('data', (d) => { if (silent) return; for (const _ of String(d).matchAll(/^\*\d+/gm)) s.write(/info/i.test(String(d)) ? '$14\r\nredis_mode:x\r\n\r\n' : '+PONG\r\n'); }); });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const redis = createRedis(`redis://127.0.0.1:${(server.address() as AddressInfo).port}`);
    const time = async () => { const t = Date.now(); const ok = await redis.ping().then(() => true, () => false); return { ok, ms: Date.now() - t }; };
    try {
      await vi.waitFor(async () => expect((await time()).ok).toBe(true), { timeout: 3_000 });
      silent = true;
      const first = await Promise.all(Array.from({ length: 10 }, time));
      expect(first.every((r) => !r.ok && r.ms < 700)).toBe(true);
      const next = await Promise.all(Array.from({ length: 10 }, time));
      expect(next.every((r) => !r.ok && r.ms < 50)).toBe(true);
      silent = false; for (const s of sockets) s.destroy();
      await vi.waitFor(async () => expect((await time()).ok).toBe(true), { timeout: 5_000, interval: 100 });
    } finally { redis.disconnect(); for (const s of sockets) s.destroy(); server.close(); }
  });
});
