import { describe, expect, it } from 'vitest';
import { edge, frames, reach } from '@/lib/wave';

const points = (clip: string) => clip.replace(/^polygon\((evenodd,)?|\)$/g, '').split(',').map((p) => p.trim().split(' ').map(parseFloat) as [number, number]);
const inside = ([x, y]: [number, number], shape: [number, number][]) => shape.reduce((odd, [x1, y1], i) => { const [x2, y2] = shape[(i + 1) % shape.length]!; return (y1 > y) !== (y2 > y) && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 ? !odd : odd; }, false);

describe('la ola del cambio de tema', () => {
  for (const pool of [{ x: 380, y: 250, width: 1440, height: 900 }, { x: 40, y: 800, width: 390, height: 844 }]) it(`nace en el punto elegido y termina cubriendo ${pool.width} px`, () => {
    const { next, before } = frames(pool), corners: [number, number][] = [[1, 1], [pool.width - 1, 1], [1, pool.height - 1], [pool.width - 1, pool.height - 1]];
    expect(points(next[0]!).every(([x, y]) => x === pool.x && y === pool.y)).toBe(true);
    for (const c of corners) { expect(inside(c, points(next[0]!))).toBe(false); expect(inside(c, points(next.at(-1)!))).toBe(true); }
    // Todos los cuadros con los mismos puntos: si no, el navegador salta en vez de moverse
    expect(new Set(next.map((f) => points(f).length)).size + new Set(before.map((f) => points(f).length)).size).toBe(2);
  });
  it('el borde ondula sin alejarse mucho del círculo', () => {
    const pool = { x: 0, y: 0, width: 1000, height: 1000 }, r = edge(pool, 500, 0.5).map((p) => Math.hypot(...(p.split(' ').map(parseFloat) as [number, number])));
    expect(Math.max(...r) - Math.min(...r)).toBeGreaterThan(20); expect(Math.min(...r)).toBeGreaterThan(460); expect(reach(pool)).toBeCloseTo(1414.2, 1);
  });
});
