import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/fallo/route';
import { failure, mayReload, reloadWhenUp } from '@/lib/recovery';

const memory = () => { const data = new Map<string, string>(); return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } }; };
afterEach(() => vi.restoreAllMocks());

describe('cuando la página se cae en el navegador', () => {
  it('recarga sola una vez, no en ciclo', () => {
    const store = memory(), now = 1_000_000;
    expect([mayReload(() => store, now), mayReload(() => store, now + 5_000), mayReload(() => store, now + 60_000)]).toEqual([true, false, true]);
  });
  it('si no puede recordar que ya recargó, no recarga', () => {
    expect(mayReload(() => { throw new Error('bloqueado'); })).toBe(false);
    expect(mayReload(() => ({ getItem: () => null, setItem: () => undefined }))).toBe(false);
  });
  it('espera a que el sitio responda antes de recargar', async () => {
    let asked = 0, reloads = 0;
    // Primero corta la conexión, después está a medio encender, y a la tercera responde
    const server = createServer((req, res) => { asked++; if (asked === 1) req.socket.destroy(); else res.writeHead(asked === 2 ? 502 : 200).end(); });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const site = `http://127.0.0.1:${(server.address() as AddressInfo).port}/icon.png`, reload = () => { reloads++; };
    expect([await reloadWhenUp(3, 0, site, reload), asked, reloads]).toEqual([true, 3, 1]);
    server.closeAllConnections(); await new Promise((r) => server.close(r));
    expect([await reloadWhenUp(2, 0, site, reload), reloads]).toEqual([false, 1]);
  });
  it('anota el fallo, solo desde el propio sitio y con tope', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const send = async (site: string, body = failure(new TypeError('se cayó'), '/capacitaciones'), length = String(Buffer.byteLength(body))) => {
      const request = new Request('http://x/fallo', { method: 'POST', headers: { 'sec-fetch-site': site, ...(length && { 'content-length': length }) }, body });
      return [(await POST(request)).status, request.bodyUsed];
    };
    expect(await send('cross-site')).toEqual([404, false]);
    // Sin decir cuánto pesa, o pesando de más, ni se lee
    expect(await send('same-origin', undefined, '')).toEqual([404, false]);
    expect(await send('same-origin', undefined, '8001')).toEqual([404, false]);
    expect(log).not.toHaveBeenCalled();
    for (let i = 0; i < 40; i++) expect(await send('same-origin')).toEqual([204, i < 30]);
    expect(log).toHaveBeenCalledTimes(30);
    expect(log.mock.calls[0]![1]).toContain('TypeError: se cayó');
  });
});
