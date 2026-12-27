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
    const reload = vi.fn(), send = vi.fn().mockRejectedValueOnce(new Error('sin red')).mockResolvedValueOnce(new Response(null, { status: 502 })).mockResolvedValueOnce(new Response(null));
    expect(await reloadWhenUp(3, 0, send, reload)).toBe(true);
    expect([send.mock.calls.length, reload.mock.calls.length]).toEqual([3, 1]);
    expect(await reloadWhenUp(2, 0, vi.fn().mockRejectedValue(new Error('sin red')), reload)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it('anota el fallo, solo desde el propio sitio y con tope', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const send = (site: string) => POST(new Request('http://x/fallo', { method: 'POST', headers: { 'sec-fetch-site': site }, body: failure(new TypeError('se cayó'), '/capacitaciones') }));
    expect((await send('cross-site')).status).toBe(404);
    expect(log).not.toHaveBeenCalled();
    for (let i = 0; i < 40; i++) expect((await send('same-origin')).status).toBe(204);
    expect(log).toHaveBeenCalledTimes(30);
    expect(log.mock.calls[0]![1]).toContain('TypeError: se cayó');
  });
});
