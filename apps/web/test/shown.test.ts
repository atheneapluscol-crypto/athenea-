import { QueryClient } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
import { inTurn, saveShown, waiting } from '@/lib/shown';

const told = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({ toast: { error: told } }));

/** Un guardado que termina cuando se le diga. */
const pending = () => { let done!: () => void, fail!: (why: Error) => void; const save = vi.fn(() => new Promise<void>((yes, no) => { done = yes; fail = no; })); return { save, done: () => done(), fail: (why: string) => fail(new Error(why)) }; };
const list = () => { const client = new QueryClient(); client.setQueryData(['x'], ['a', 'b', 'c']); return { client, shown: () => client.getQueryData<string[]>(['x'])!.join('') }; };
const started = (save: ReturnType<typeof vi.fn>) => vi.waitFor(() => expect(save).toHaveBeenCalled());

it('lo que se guarda de una misma cosa llega en el orden en que se hizo, aunque algo falle', async () => {
  const order: string[] = [], step = (name: string, ms: number, bad = false) => inTurn('a', async () => { await new Promise((r) => setTimeout(r, ms)); order.push(name); if (bad) throw new Error(name); });
  const all = Promise.allSettled([step('uno', 20), step('dos', 5, true), step('tres', 0)]), other = inTurn('b', async () => { order.push('aparte'); });
  expect(waiting('a')).toBe(true);
  await Promise.all([all, other]); await Promise.resolve();
  expect(order).toEqual(['aparte', 'uno', 'dos', 'tres']);
  expect(waiting('a')).toBe(false);
});
it('se ve enseguida; dos cambios seguidos se guardan uno tras otro y se pregunta al servidor una sola vez, al final', async () => {
  const { client, shown } = list(), ask = vi.spyOn(client, 'invalidateQueries'), one = pending(), two = pending();
  const first = saveShown<string[]>(client, 'x', () => ['b', 'a', 'c'], one.save), second = saveShown<string[]>(client, 'x', (l) => l.toReversed(), two.save);
  await started(one.save);
  expect([shown(), two.save.mock.calls.length]).toEqual(['cab', 0]);
  one.done(); await first; expect(ask).not.toHaveBeenCalled();
  await started(two.save); two.done();
  expect(await second).toBe(true);
  await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
  expect(shown()).toBe('cab');
});
it('de dos cambios seguidos se deshace solo el que falló; si fallan los dos, queda como al principio aunque no se pueda volver a preguntar', async () => {
  for (const [bad, left] of [[[true, true], 'abc'], [[true, false], 'cba'], [[false, true], 'bac']] as const) {
    const { client, shown } = list(), saves = [pending(), pending()] as const; vi.spyOn(client, 'invalidateQueries').mockResolvedValue();
    const all = [saveShown<string[]>(client, 'x', ([a, b, ...rest]) => [b!, a!, ...rest], saves[0].save), saveShown<string[]>(client, 'x', (l) => l.toReversed(), saves[1].save)];
    for (const i of [0, 1] as const) { await started(saves[i].save); if (bad[i]) saves[i].fail('no'); else saves[i].done(); await all[i]; }
    expect(shown(), String(bad)).toBe(left);
  }
});
it('si no se pudo, lo dice y vuelve a como estaba; lo que se movió después se respeta', async () => {
  const { client, shown } = list(), one = pending(), saving = saveShown<string[]>(client, 'x', () => ['c'], one.save);
  await started(one.save); one.fail('Sin conexión');
  expect([await saving, shown(), told.mock.lastCall]).toEqual([false, 'abc', ['Sin conexión']]);
  const two = pending(), again = saveShown<string[]>(client, 'x', () => ['c'], two.save);
  await started(two.save); client.setQueryData(['x'], ['b']); two.fail('Otra vez');
  expect([await again, shown()]).toEqual([false, 'b']);
});
