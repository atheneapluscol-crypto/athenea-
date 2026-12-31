import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api';
import { isPhoto, sort, uploadAll } from '@/lib/photo-batch';

const photo = (name: string, type = 'image/jpeg') => new File(['x'], name, { type });
const at = (sku: string, n = 0) => ({ sku, at: n });
afterEach(() => { vi.useRealTimers(); });

describe('una tanda de fotos', () => {
  it('junta las de cada producto, en su orden, y dice cuáles no son de nadie', () => {
    const files = ['A-10.jpg', 'A-2.jpg', 'A.jpg', 'IMG_1.jpg', 'B.jpg'].map((n) => photo(n)), { groups, lost } = sort(files, [at('A', 10), at('A', 2), at('A'), null, at('B')]);
    expect(groups.map((g) => [g.sku, g.files.map((f) => f.name)])).toEqual([['A', ['A.jpg', 'A-2.jpg', 'A-10.jpg']], ['B', ['B.jpg']]]);
    expect(lost).toEqual(['IMG_1.jpg']);
    expect(sort(Array.from({ length: 15 }, (_, i) => photo(`A-${i}.jpg`)), Array.from({ length: 15 }, (_, i) => at('A', i))).groups[0]!.files).toHaveLength(12);
  });
  it('solo sube fotos', () => expect([photo('a.jpg'), photo('a.gif', 'image/gif'), photo('a.pdf', 'application/pdf'), new File([], 'a.png', { type: 'image/png' })].map(isPhoto)).toEqual([true, false, false, false]));

  const groups = (n: number) => Array.from({ length: n }, (_, i) => ({ sku: `S${i}`, files: [photo(`S${i}.jpg`)] }));
  it('va guardando por tandas, y una que no se deja subir no frena a las demás', async () => {
    const saved: string[][] = [], step = vi.fn();
    const result = await uploadAll(groups(45), { upload: async (f) => { if (f.name === 'S7.jpg') throw new ApiError(400, 'dañada'); return `u/${f.name}`; }, save: async (items) => { saved.push(items.map((i) => i.sku)); }, step, stopped: () => false });
    expect(result).toEqual({ done: 44, failed: ['S7'] });
    expect([saved.map((s) => s.length), new Set(saved.flat()).size, step.mock.calls.length]).toEqual([[20, 20, 4], 44, 44]);
  });
  it('si el servidor pide ir más despacio, espera y sigue', async () => {
    vi.useFakeTimers();
    let tries = 0;
    const going = uploadAll(groups(1), { upload: async () => { if (++tries < 3) throw new ApiError(429, 'despacio'); return 'u'; }, save: async () => undefined, step: () => undefined, stopped: () => false });
    await vi.runAllTimersAsync();
    expect([await going, tries]).toEqual([{ done: 1, failed: [] }, 3]);
  });
  it('al pararla, lo que ya subió queda guardado', async () => {
    let up = 0; const saved: string[] = [];
    const { done } = await uploadAll(groups(100), { upload: async () => { up++; return 'u'; }, save: async (items) => { saved.push(...items.map((i) => i.sku)); }, step: () => undefined, stopped: () => up >= 10 });
    expect(done).toBe(saved.length); expect(done).toBeGreaterThanOrEqual(10); expect(done).toBeLessThan(20);
  });
});
