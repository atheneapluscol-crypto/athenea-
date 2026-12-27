import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { SiteService } from '../../src/modules/site/index.js';
import { CleanupService } from '../../src/platform/cleanup.service.js';
import { startApp, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => { h = await startApp(); });
afterAll(() => h.app.close());
beforeEach(() => h.reset());

it('entrega las imágenes propias para siempre, y nada de fuera de su carpeta', async () => {
  const dir = join(process.env.MEDIA_DIR!, 'img/a');
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, '320.webp'), 'foto');
  const get = (url: string) => h.app.inject({ method: 'GET', url });
  const photo = await get('/media/img/a/320.webp');
  expect([photo.statusCode, photo.body, photo.headers['content-type'], photo.headers['cache-control']]).toEqual([200, 'foto', 'image/webp', 'public, max-age=31536000, immutable']);
  for (const url of ['/media/img/a/999.webp', '/media/img/a/', '/media/..%2f..%2f..%2fetc/passwd']) expect((await get(url)).statusCode).toBeGreaterThanOrEqual(400);
});

it('llena, responde 503 al instante en vez de encolar, y al vaciarse vuelve sola', async () => {
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  const slow = vi.spyOn(h.app.get(SiteService), 'contentJson').mockImplementation(async () => { await gate; return '{}'; });
  const waiting = Array.from({ length: 80 }, () => h.app.inject({ method: 'GET', url: '/site' }));
  await vi.waitFor(() => expect(slow).toHaveBeenCalledTimes(80));
  const extra = await h.app.inject({ method: 'GET', url: '/catalog/categories' });
  expect([extra.statusCode, extra.headers['retry-after']]).toEqual([503, '2']);
  // La salud contesta siempre: si no, el servidor se reiniciaría justo cuando más se necesita
  expect((await h.app.inject({ method: 'GET', url: '/health/live' })).statusCode).toBe(200);
  release();
  expect((await Promise.all(waiting)).every((r) => r.statusCode === 200)).toBe(true);
  slow.mockRestore();
  expect((await h.app.inject({ method: 'GET', url: '/catalog/categories' })).statusCode).toBe(200);
});

it('la limpieza quita lo vencido y nada más', async () => {
  const { cookie } = await h.admin();
  const user = await h.db.user.findFirstOrThrow(), old = new Date(Date.now() - 40 * 86_400_000);
  await h.db.session.create({ data: { tokenHash: 'vencida', userId: user.id, expiresAt: old } });
  const job = { fileName: 'a.xlsx', payload: {}, summary: {}, errors: [], createdBy: user.id };
  await h.db.importJob.createMany({ data: [{ ...job, status: 'READY', createdAt: old }, { ...job, status: 'DONE', createdAt: old }, { ...job, status: 'READY' }] });
  await new CleanupService(h.db).run();
  expect(await h.db.session.count({ where: { tokenHash: 'vencida' } })).toBe(0);
  expect((await h.call('GET', '/auth/me', { cookie })).status).toBe(200);
  expect(await h.db.importJob.count()).toBe(2);
});
