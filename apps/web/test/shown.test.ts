import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { toast } from 'sonner';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { inTurn, saveShown, waiting } from '@/lib/shown';

/** Un servidor de verdad que guarda una lista. Con `refuse` rechaza los guardados en ese orden; con `deaf` no contesta qué tiene; y espera a `gate` para guardar. */
let kept = '', asked = 0, refuse: boolean[] = [], deaf = false, gate = Promise.resolve();
const got: string[] = [], server = createServer((req, res) => {
  if (req.method === 'GET') { asked++; res.writeHead(deaf ? 503 : 200).end(JSON.stringify([...kept])); return; }
  void text(req).then((body) => { got.push(body); void gate.then(() => { if (refuse.shift()) { res.writeHead(500).end(); return; } kept = body; res.end(); }); });
});
let url = '';
beforeAll(async () => { await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
afterAll(() => { server.closeAllConnections(); server.close(); });
beforeEach(() => { kept = 'abc'; asked = 0; refuse = []; deaf = false; gate = Promise.resolve(); got.length = 0; });

const ask = async (init?: RequestInit) => { const res = await fetch(url, init); if (!res.ok) throw new Error('No se pudo'); return res; };
/** La lista a la vista, como en el panel: se pregunta al abrir y cada vez que algo la da por vieja. */
async function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }), watch = new QueryObserver<string[]>(client, { queryKey: ['x'], queryFn: async () => (await ask()).json() as Promise<string[]> });
  watch.subscribe(() => undefined); await vi.waitFor(() => expect(watch.getCurrentResult().isSuccess).toBe(true));
  return { client, shown: () => client.getQueryData<string[]>(['x'])!.join(''), put: (change: (list: string[]) => string[]) => saveShown<string[]>(client, 'x', change, (list) => ask({ method: 'PUT', body: list.join('') })) };
}
const swap = ([a, b, ...rest]: string[]) => [b!, a!, ...rest], flip = (list: string[]) => list.toReversed();

it('lo que se guarda de una misma cosa llega en el orden en que se hizo, aunque algo falle', async () => {
  const order: string[] = [], step = (name: string, ms: number, bad = false) => inTurn('a', async () => { await new Promise((r) => setTimeout(r, ms)); order.push(name); if (bad) throw new Error(name); });
  const all = Promise.allSettled([step('uno', 20), step('dos', 5, true), step('tres', 0)]), other = inTurn('b', async () => { order.push('aparte'); });
  expect(waiting('a')).toBe(true);
  await Promise.all([all, other]); await Promise.resolve();
  expect(order).toEqual(['aparte', 'uno', 'dos', 'tres']);
  expect(waiting('a')).toBe(false);
});
it('se ve enseguida; dos cambios seguidos se guardan uno tras otro y se pregunta al servidor una sola vez, al final', async () => {
  let free = () => undefined as void; gate = new Promise((r) => { free = r; });
  const { shown, put } = await open(), first = put(swap), second = put(flip);
  await vi.waitFor(() => expect(shown()).toBe('cab'));
  expect(kept).toBe('abc'); free();
  expect(await Promise.all([first, second])).toEqual([true, true]);
  await vi.waitFor(() => expect(asked).toBe(2));
  expect([shown(), kept, ...got]).toEqual(['cab', 'cab', 'bac', 'cab']);
});
it('de dos cambios seguidos se deshace solo el que falló, y el otro no lo lleva encima; si no se puede volver a preguntar, queda igual de bien', async () => {
  for (const [bad, left] of [[[true, true], 'abc'], [[true, false], 'cba'], [[false, true], 'bac']] as const) for (const quiet of [false, true]) {
    kept = 'abc'; deaf = false; const { shown, put } = await open(); refuse = [...bad]; deaf = quiet;
    expect(await Promise.all([put(swap), put(flip)])).toEqual(bad.map((b) => !b));
    await new Promise((r) => setTimeout(r, 30));
    expect([shown(), kept], `${bad} ${quiet}`).toEqual([left, left]);
  }
  expect(toast.getHistory().at(-1)).toMatchObject({ type: 'error', title: 'No se pudo' });
});
it('si a mitad de un guardado llega la lista de antes, el siguiente cambio no deshace el primero', async () => {
  let free = () => undefined as void; gate = new Promise((r) => { free = r; });
  const { client, shown, put } = await open(), first = put(swap); await vi.waitFor(() => expect(got).toHaveLength(1));
  client.setQueryData(['x'], [...'abc']); const second = put(flip); await vi.waitFor(() => expect(shown()).toBe('cab')); free();
  expect([await first, await second, kept]).toEqual([true, true, 'cab']);
});
it('un cambio que espera su turno sale sobre la lista que llegó mientras esperaba', async () => {
  let free = () => undefined as void; gate = new Promise((r) => { free = r; });
  const { client, shown, put } = await open(), first = put(flip), second = put((list) => list.map((x) => (x === 'b' ? 'B' : x))); await vi.waitFor(() => expect(got).toHaveLength(1));
  client.setQueryData(['x'], [...'abcd']); free();
  expect([await first, await second, ...got, shown()]).toEqual([true, true, 'cba', 'dcBa', 'dcBa']);
});
it('lo que llegó mientras tanto se respeta', async () => {
  const { client, shown, put } = await open(); refuse = [true]; deaf = true; let free = () => undefined as void; gate = new Promise((r) => { free = r; });
  const saving = put(flip); await vi.waitFor(() => expect(got).toHaveLength(1));
  client.setQueryData(['x'], ['z']); free();
  expect([await saving, shown()]).toEqual([false, 'z']);
});
