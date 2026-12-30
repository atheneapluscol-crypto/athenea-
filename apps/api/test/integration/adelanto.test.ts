import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { ConfigValues } from '../../src/platform/config.js';
import { createRedis } from '../../src/platform/redis.js';
import { WarmerService } from '../../src/platform/warmer.service.js';

/** Una web de mentira: su mapa, una lista de siete páginas y tres fichas. */
const redis = createRedis(process.env.REDIS_URL!), map = (...paths: string[]) => paths.map((p) => `<loc>https://web.test${p}</loc>`).join('');
let web: Server, url: string, asked: string[] = [], version = 'v1', slow = 0;
const answer = (path: string) => {
  if (path === '/version') return version;
  if (path === '/sitemap.xml') return map('/sitemap/general.xml', '/sitemap/productos-0.xml');
  if (path === '/sitemap/general.xml') return map('', '/categoria/juegos');
  if (path === '/sitemap/productos-0.xml') return map('/producto/a', '/producto/b', '/producto/c');
  const page = Number(/^\/categoria\/juegos(?:\/recomendados\/(\d))?$/.exec(path)?.[1] ?? (path === '/categoria/juegos' ? 1 : 0));
  return page && page < 7 ? `<a class="x" href="/categoria/juegos/recomendados/${page + 1}" rel="next">` : '<p>';
};
beforeAll(async () => {
  web = createServer((req, res) => { if (req.url !== '/version') asked.push(req.url!); setTimeout(() => res.end(answer(req.url!)), slow); });
  await new Promise<void>((r) => web.listen(0, '127.0.0.1', r)); url = `http://127.0.0.1:${(web.address() as AddressInfo).port}`;
  await vi.waitFor(() => redis.ping());
});
beforeEach(async () => { asked = []; version = 'v1'; slow = 0; await redis.flushdb(); });
afterAll(() => { web.closeAllConnections(); web.close(); redis.disconnect(); });
const warmer = (...urls: string[]) => new WarmerService(redis, { WEB_URL: urls } as unknown as ConfigValues);

it('deja hechas todas las páginas del mapa, y las primeras de cada lista en todos sus órdenes', async () => {
  const one = warmer(url);
  expect(await one.round((await one.state())!)).toBe(13);
  expect(asked.filter((p) => !p.startsWith('/sitemap'))).toEqual(['/', '/categoria/juegos', ...[2, 3, 4, 5].map((n) => `/categoria/juegos/recomendados/${n}`), ...['menor-precio', 'mayor-precio', 'nuevos', 'nombre'].map((s) => `/categoria/juegos/${s}/1`), '/producto/a', '/producto/b', '/producto/c']);
});
it('se nota cuándo hay que volver a empezar: otra versión, o todo el catálogo cambiado', async () => {
  const one = warmer(url), states = [await one.state()];
  version = 'v2'; states.push(await one.state());
  await redis.zadd('cambios', 5, 'catalog:p:a'); states.push(await one.state());
  await redis.zadd('cambios', 7, 'catalog'); states.push(await one.state());
  expect([states[0] !== states[1], states[1] === states[2], states[2] !== states[3]]).toEqual([true, true, true]);
});
it('con la web ocupada baja el ritmo, y al apagarse suelta enseguida', async () => {
  slow = 150;
  const one = warmer(url); one.onApplicationBootstrap();
  await vi.waitFor(() => expect(asked).toContain('/categoria/juegos'), { timeout: 5_000 });
  const n = asked.length; await new Promise((r) => setTimeout(r, 1_000));
  expect(asked.length - n).toBeLessThanOrEqual(1);
  one.onModuleDestroy(); await new Promise((r) => setTimeout(r, 200));
  const end = asked.length; await new Promise((r) => setTimeout(r, 500));
  expect(asked.length).toBe(end);
});
it('una respuesta que se corta a la mitad no tumba el proceso, ni deja la vuelta por hecha', async () => {
  const broken = createServer((_, res) => { res.writeHead(200, { 'content-length': '100' }); res.write('a medias'); setTimeout(() => res.destroy(), 20); });
  await new Promise<void>((r) => broken.listen(0, '127.0.0.1', r));
  const one = warmer(`http://127.0.0.1:${(broken.address() as AddressInfo).port}`);
  expect(await one.state()).toBeUndefined();
  await expect(one.round('v1')).rejects.toThrow();
  broken.close();
});
it('sin web, o con la web apagada, no hace nada ni falla', async () => {
  warmer().onApplicationBootstrap();
  expect(await warmer('http://127.0.0.1:1').state()).toBeUndefined();
  expect(asked).toEqual([]);
});
