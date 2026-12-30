import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';
import { NotFoundException } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CacheService, type NotifyWeb } from '../../src/platform/cache.service.js';
import { createNotifyWeb } from '../../src/platform/notify-web.js';
import { createRedis } from '../../src/platform/redis.js';
import { wire } from './wire.js';

const redis = createRedis(process.env.REDIS_URL!);
beforeAll(() => vi.waitFor(() => redis.ping()));
beforeEach(() => redis.flushdb());
afterAll(() => redis.disconnect());

const cache = (build?: string, notify?: NotifyWeb) => new CacheService(redis, notify, build);
/** Consulta que cuenta cuántas veces se hizo. */
const counted = (value: unknown, ms = 0) => { const load = Object.assign(async () => { load.times++; await new Promise((r) => setTimeout(r, ms)); return value; }, { times: 0 }); return load; };
const broken = async () => { throw new Error('sin base'); };
const gate = () => { let open!: (v: string) => void; const wait = new Promise<string>((r) => { open = r; }); return { open, wait: () => wait }; };

describe('una respuesta guardada', () => {
  it('mil peticiones a la vez hacen una sola consulta', async () => {
    const c = cache(), load = counted({ ok: 1 }, 5);
    expect(new Set(await Promise.all(Array.from({ length: 1000 }, () => c.json('catalog', 'k', load))))).toEqual(new Set(['{"ok":1}']));
    expect(load.times).toBe(1);
  });
  it('lo repetido sale de la memoria, sin ir a Redis cada vez; otra copia de la API sí lo encuentra allí', async () => {
    const line = await wire(process.env.REDIS_URL!), near = createRedis(line.url);
    try {
      await vi.waitFor(() => near.ping());
      const c = new CacheService(near), load = counted(1), before = line.sent;
      for (let i = 0; i < 100; i++) await c.json('catalog', 'k', load);
      // La versión, buscar y guardar
      expect([load.times, line.sent - before]).toEqual([1, 3]);
      expect(await cache().json('catalog', 'k', broken)).toBe('1');
    } finally { near.disconnect(); line.close(); }
  });
  it('un cambio lo ve esta copia al instante y las otras en menos de un segundo', async () => {
    const [here, there] = [cache(), cache()];
    for (const c of [here, there]) await c.json('catalog', 'k', async () => 'viejo');
    await here.invalidate('catalog');
    expect(await here.json('catalog', 'k', async () => 'nuevo')).toBe('"nuevo"');
    await vi.waitFor(async () => expect(await there.json('catalog', 'k', async () => 'otro')).toBe('"nuevo"'), { timeout: 900 });
  });
  it('lo que solo venció se entrega sin esperar, y la nueva queda para el siguiente', async () => {
    const c = cache(), slow = gate();
    await c.json('catalog', 'k', async () => 'antes', { ttlSeconds: 0, local: true });
    expect(await c.json('catalog', 'k', slow.wait, { ttlSeconds: 60, local: true })).toBe('"antes"');
    slow.open('ahora');
    await vi.waitFor(async () => expect(await c.json('catalog', 'k', broken, { local: true })).toBe('"ahora"'));
    // Con paciencia se espera la nueva, y si no alcanza a llegar, la de antes
    const wait = { ttlSeconds: 0, local: true, patienceMs: 200 };
    await c.json('training', 'k', async () => 1, wait);
    expect(await c.json('training', 'k', counted(2, 20), wait)).toBe('2');
    expect(await c.json('training', 'k', counted(3, 600), wait)).toBe('2');
    // Un cambio no espera a nadie: lo anterior ya no se entrega
    await c.json('catalog', 'x', async () => 'viejo'); await c.invalidate('catalog');
    expect(await c.json('catalog', 'x', counted('nuevo', 50))).toBe('"nuevo"');
  });
  it('sin Redis no se sabe si otra copia cambió algo: lo vencido se vuelve a preguntar', async () => {
    const off = { get: broken, set: broken, incr: broken, zadd: broken, zrangebyscore: broken } as unknown as ConstructorParameters<typeof CacheService>[0], c = new CacheService(off);
    await c.json('catalog', 'k', async () => 1, { ttlSeconds: 0 });
    expect(await c.json('catalog', 'k', counted(2, 50))).toBe('2');
  });
  it('cambiar las capacitaciones no obliga a rehacer el catálogo', async () => {
    const c = cache(), load = counted(1);
    await c.json('catalog', 'k', load); await c.invalidate('training'); await c.json('catalog', 'k', load);
    expect(load.times).toBe(1);
  });
  it('una API recién publicada no entrega lo que guardó la anterior', async () => {
    await cache('a').json('catalog', 'k', async () => 'forma vieja');
    expect(await cache('b').json('catalog', 'k', async () => 'forma nueva')).toBe('"forma nueva"');
  });
  it('una lectura vieja en curso no sobrevive a la invalidación', async () => {
    const c = cache(), slow = gate(), reading = c.json('catalog', 'k', slow.wait);
    await new Promise((r) => setTimeout(r, 20));
    await c.invalidate('catalog'); slow.open('viejo'); await reading;
    expect(await c.json('catalog', 'k', async () => 'nuevo')).toBe('"nuevo"');
    // Tampoco sin Redis, donde no hay versión que las distinga
    const line = await wire(process.env.REDIS_URL!), far = createRedis(line.url);
    try {
      await vi.waitFor(() => far.ping());
      line.cut();
      const alone = new CacheService(far), late = gate(), load = vi.fn(late.wait), old = alone.json('catalog', 'k', load);
      await vi.waitFor(() => expect(load).toHaveBeenCalled(), { timeout: 3_000 });
      await alone.invalidate('catalog'); late.open('viejo'); await old;
      expect(await alone.json('catalog', 'k', async () => 'nuevo')).toBe('"nuevo"');
    } finally { far.disconnect(); line.close(); }
  });
  it('no guarda errores', async () => {
    const c = cache();
    await expect(c.json('training', 'k', broken)).rejects.toThrow('sin base');
    expect(await c.json('training', 'k', async () => 2)).toBe('2');
  });
  it('lo que inventa un visitante no llega a Redis, y en memoria tiene tope', async () => {
    const c = cache(), big = 'x'.repeat(1024 * 1024);
    for (let i = 0; i < 60; i++) await c.json('catalog', `busqueda-${i}`, async () => big, { local: true });
    expect(await redis.keys('c:*')).toEqual([]);
    const again = counted(big);
    await c.json('catalog', 'busqueda-59', again, { local: true }); expect(again.times).toBe(0);
    await c.json('catalog', 'busqueda-0', again, { local: true }); expect(again.times).toBe(1);
  });
});

describe('cuando la base falla', () => {
  const known = async () => { const c = cache(); await c.json('catalog', 'k', async () => 'buena'); await c.invalidate('catalog'); return c; };
  it('caída: entrega la última respuesta buena', async () => expect(await (await known()).json('catalog', 'k', broken)).toBe('"buena"'));
  it('lenta: no espera más de un segundo, y la nueva queda lista para el siguiente', async () => {
    const c = await known(), slow = gate(), start = Date.now();
    expect(await c.json('catalog', 'k', slow.wait)).toBe('"buena"');
    expect(Date.now() - start).toBeLessThan(1_300);
    slow.open('nueva');
    await vi.waitFor(async () => expect(await c.json('catalog', 'k', async () => 'otra')).toBe('"nueva"'));
  });
  it('lo que se borró no revive', async () => {
    const c = await known();
    await expect(c.json('catalog', 'k', async () => { throw new NotFoundException(); })).rejects.toThrow(NotFoundException);
    await expect(c.json('catalog', 'k', broken)).rejects.toThrow('sin base');
  });
});

describe('Redis de verdad, con el cable cortado', () => {
  it.each(['cut', 'mute'] as const)('%s: cuesta poco, se responde desde la base, y al volver se usa de nuevo', async (failure) => {
    const line = await wire(process.env.REDIS_URL!), far = createRedis(line.url);
    try {
      await vi.waitFor(() => far.ping());
      const c = new CacheService(far);
      line[failure]();
      const time = async (n: number) => { const t = Date.now(); expect(await c.json('catalog', `k${n}`, async () => n)).toBe(String(n)); return Date.now() - t; };
      expect(Math.max(...await Promise.all(Array.from({ length: 10 }, (_, n) => time(n))))).toBeLessThan(1_300);
      await new Promise((r) => setTimeout(r, 520));
      expect(Math.max(...await Promise.all(Array.from({ length: 10 }, (_, n) => time(n + 10))))).toBeLessThan(450);
      line.fix();
      await vi.waitFor(() => far.ping(), { timeout: 5_000, interval: 100 });
    } finally { far.disconnect(); line.close(); }
  });
});

describe('avisar a la web', () => {
  const servers: Server[] = [];
  const web = async (heard: string[]) => {
    const server = createServer((req, res) => { void Promise.all([redis.get('v:training'), text(req)]).then(([v, body]) => { heard.push(`${req.method} ${req.url} ${body} ${req.headers['x-web-key']} v${v}`); res.end(); }); });
    servers.push(server); await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  };
  afterAll(() => servers.forEach((s) => { s.closeAllConnections(); s.close(); }));
  it('a cada copia, con el cambio ya hecho, y otra vez cuando ya lo saben todas; una web caída no estorba', async () => {
    const [one, two]: string[][] = [[], []], notify = createNotifyWeb([await web(one!), 'http://127.0.0.1:1', await web(two!)], 'clave');
    await cache('a', notify).invalidate('training');
    const call = 'POST /actualizar ["training"] clave v1';
    await vi.waitFor(() => expect([one, two]).toEqual([[call], [call]]), { timeout: 700 });
    await vi.waitFor(() => expect([one, two]).toEqual([[call, call], [call, call]]), { timeout: 2_000 });
  });
  it('queda anotado qué cambió y cuándo, para la que estaba apagada; lo que nadie ve no se anota', async () => {
    const c = cache(), start = Date.now(), first = await c.changes(0);
    expect(first.changes).toEqual([['inicio', first.now]]);
    await c.invalidate('catalog', ['catalog:p:netflix', 'catalog:en:']); await c.invalidate('training'); await c.invalidate('catalog', []);
    const { now, changes } = await c.changes(first.now + 1);
    expect(changes.map(([tag]) => tag).toSorted()).toEqual(['catalog:en:', 'catalog:p:netflix', 'training']);
    // Con un segundo de más: lo que otra copia alcanzó a contestar con lo anterior también se rehace
    for (const [, at] of changes) { expect(at).toBeGreaterThanOrEqual(start + 1_000); expect(at).toBeLessThanOrEqual(now + 1_000); }
    // Con cientos de productos a la vez sale más barato rehacerlo todo
    await c.invalidate('catalog', Array.from({ length: 301 }, (_, i) => `catalog:p:${i}`));
    expect((await c.changes(now + 1)).changes.map(([tag]) => tag)).toContain('catalog');
  });
  it('sin clave o sin web no avisa', () => expect([createNotifyWeb(['http://web:3100'], undefined), createNotifyWeb([], 'clave')]).toEqual([undefined, undefined]));
});
