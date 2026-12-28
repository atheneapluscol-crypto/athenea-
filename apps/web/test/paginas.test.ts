import { mkdirSync, mkdtempSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

/** Lo que contesta la API de mentira. */
let changes: [string, number][] = [], up = true, api: Server;
const home = process.cwd(), work = mkdtempSync(join(tmpdir(), 'paginas-')), pages = join(work, 'hechas');
const page = (html: string, tags = 'catalog,catalog:p:netflix', status = 200) => ({ kind: 'APP_PAGE', html, rscData: Buffer.from('datos'), headers: { 'x-next-cache-tags': tags }, status, segmentData: new Map([['/_tree', Buffer.from('árbol')]]) });
/** Una copia de la web recién encendida: con la memoria vacía y el mismo disco. */
const copy = async () => { vi.resetModules(); return new (await import('../paginas.mjs')).default(); };
const ask = { kind: 'APP_PAGE' }, control = { cacheControl: { revalidate: 21_600 } };

beforeAll(async () => {
  mkdirSync(join(work, '.next')); writeFileSync(join(work, '.next/BUILD_ID'), 'v1');
  api = createServer((req, res) => { const since = Number(new URL(req.url!, 'http://x').searchParams.get('desde')); res.statusCode = up && req.headers['x-web-key'] === 'clave' ? 200 : 503; res.end(JSON.stringify({ now: Date.now(), changes: changes.filter(([, at]) => at >= since) })); });
  await new Promise<void>((r) => api.listen(0, '127.0.0.1', r));
  Object.assign(process.env, { PAGES_DIR: pages, API_URL: `http://127.0.0.1:${(api.address() as AddressInfo).port}`, WEB_SERVER_KEY: 'clave' });
  process.chdir(work);
});
afterEach(() => { changes = []; up = true; });
afterAll(() => { process.chdir(home); api.close(); });

describe('las páginas ya hechas', () => {
  it('la que arma una copia les sirve a las demás, completa, y sobrevive a un reinicio', async () => {
    await (await copy()).set('/producto/netflix', page('<h1>Netflix, 30 días…</h1>'), control);
    const kept = await (await copy()).get('/producto/netflix', ask);
    expect(kept.value.html).toBe('<h1>Netflix, 30 días…</h1>');
    expect([kept.value.rscData.toString(), kept.value.segmentData.get('/_tree').toString(), kept.cacheControl]).toEqual(['datos', 'árbol', control.cacheControl]);
  });
  it('lo que no existe no llega al disco: cualquiera puede inventar direcciones', async () => {
    const one = await copy();
    await one.set('/producto/inventado', page('no está', 'catalog', 404), control);
    expect((await one.get('/producto/inventado', ask)).value.status).toBe(404);
    expect(await (await copy()).get('/producto/inventado', ask)).toBeNull();
  });
  it('un aviso deja vieja esa ficha y ninguna otra', async () => {
    const one = await copy();
    await one.set('/a', page('a', 'catalog,catalog:p:a'), control); await one.set('/b', page('b', 'catalog,catalog:p:b'), control);
    await new Promise((r) => setTimeout(r, 2)); await one.revalidateTag(['catalog:p:a']);
    expect([await one.get('/a', ask), (await one.get('/b', ask)).value.html]).toEqual([null, 'b']);
    await one.revalidateTag('catalog');
    expect(await one.get('/b', ask)).toBeNull();
  });
  it('lo que rehízo una copia no lo repite la otra', async () => {
    const one = await copy(), two = await copy();
    await one.set('/h', page('viejo', 'catalog,catalog:p:h'), control); expect((await two.get('/h', ask)).value.html).toBe('viejo');
    await new Promise((r) => setTimeout(r, 2)); await one.revalidateTag(['catalog:p:h']); await two.revalidateTag(['catalog:p:h']);
    expect([await one.get('/h', ask), await two.get('/h', ask)]).toEqual([null, null]);
    await new Promise((r) => setTimeout(r, 2)); expect(await one.get('/h', ask)).toBeNull(); await one.set('/h', page('nuevo', 'catalog,catalog:p:h'), control);
    expect((await two.get('/h', ask)).value.html).toBe('nuevo');
  });
  it('lo que cambió con la web apagada se sabe al volver', async () => {
    await (await copy()).set('/c', page('viejo', 'catalog,catalog:p:c'), control);
    changes = [['catalog:p:c', Date.now() + 1_000]];
    expect(await (await copy()).get('/c', ask)).toBeNull();
  });
  it('si la API perdió sus notas, nada de lo anterior se da por bueno', async () => {
    await (await copy()).set('/d', page('d'), control);
    changes = [['inicio', Date.now() + 1]];
    expect(await (await copy()).get('/d', ask)).toBeNull();
  });
  it('sin API se sigue mostrando lo guardado, sin esperar en cada visita', async () => {
    await (await copy()).set('/e', page('e'), control);
    up = false;
    expect((await (await copy()).get('/e', ask)).value.html).toBe('e');
  });
  it('un cambio mientras se armaba la página la deja vieja, aunque termine después', async () => {
    const one = await copy();
    expect(await one.get('/f', ask)).toBeNull();
    await new Promise((r) => setTimeout(r, 5)); await one.revalidateTag(['catalog:p:f']); await new Promise((r) => setTimeout(r, 5));
    await one.set('/f', page('con el precio anterior', 'catalog,catalog:p:f'), control);
    expect(await one.get('/f', ask)).toBeNull();
    await one.set('/f', page('con el nuevo', 'catalog,catalog:p:f'), control);
    expect((await one.get('/f', ask)).value.html).toBe('con el nuevo');
  });
  it('una respuesta de la API guardada también caduca con su nombre', async () => {
    const one = await copy(), data = { kind: 'FETCH', data: { body: '{}' }, revalidate: 21_600 };
    await one.set('k', data, { fetchCache: true, tags: ['catalog:arbol'] });
    expect((await one.get('k', { kind: 'FETCH', tags: ['catalog', 'catalog:arbol'], softTags: [] })).value).toBe(data);
    await new Promise((r) => setTimeout(r, 2)); await one.revalidateTag(['catalog:arbol']);
    expect(await one.get('k', { kind: 'FETCH', tags: ['catalog', 'catalog:arbol'], softTags: [] })).toBeNull();
  });
  it('si cambia todo a la vez, se rehacen de a pocas; las demás muestran la de antes hasta que les toque', async () => {
    const one = await copy(), keys = Array.from({ length: 8 }, (_, i) => `/r${i}`);
    for (const key of keys) await one.set(key, page('antes'), control);
    await new Promise((r) => setTimeout(r, 2)); await one.revalidateTag(['catalog']);
    const got = []; for (const key of keys) got.push((await one.get(key, ask))?.value.html);
    expect(got).toEqual([...Array(6).fill(undefined), 'antes', 'antes']);
    await one.set('/r0', page('ahora'), control);
    expect(await one.get('/r6', ask)).toBeNull();
    expect((await one.get('/r0', ask)).value.html).toBe('ahora');
  });
  it('la memoria tiene tope; lo que ya no cabe sale del disco', async () => {
    const one = await copy(), big = 'x'.repeat(1024 * 1024);
    for (let i = 0; i < 140; i++) await one.set(`/g${i}`, page(big, 'catalog', i ? 404 : 200), control);
    expect((await one.get('/g0', ask)).value.html.length).toBe(big.length);
    expect(await one.get('/g1', ask)).toBeNull();
    expect((await one.get('/g139', ask)).value.html.length).toBe(big.length);
  });
  it('lo que Next recuerda de cada dirección también tiene tope', async () => {
    const one = await copy(), { cacheControls } = (await import('next/dist/server/lib/incremental-cache/shared-cache-controls.external.js')).SharedCacheControls as unknown as { cacheControls: Map<string, object> };
    for (let i = 0; i <= 100_000; i++) cacheControls.set(`/inventada-${i}`, {});
    await one.get('/otra', ask);
    expect(cacheControls.size).toBe(0);
  });
  it('las carpetas de versiones anteriores se van solas, pero no mientras otra copia las usa', async () => {
    mkdirSync(join(pages, 'v0')); utimesSync(join(pages, 'v0'), 1, 1);
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    await copy();
    mkdirSync(join(pages, 'v2')); utimesSync(join(pages, 'v2'), Date.now() / 1000 + 60, Date.now() / 1000 + 60); // la que se publica después
    expect(readdirSync(pages)).toEqual(['v0', 'v1', 'v2']);
    vi.advanceTimersByTime(15 * 60_000); vi.useRealTimers();
    await vi.waitFor(() => expect(readdirSync(pages)).toEqual(['v1', 'v2']));
  });
});
