import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GUIDES } from '@/guides';
import SHOTS from '@/guides/shots.json';
import { dayName, fill, missing, PAY_AT, priceRange, seenIn, startAt, stepAt, twoWeeks } from '@/lib/guide';

const files = resolve(import.meta.dirname, '../public'), all = Object.entries(GUIDES), steps = all.flatMap(([, g]) => g.steps);

describe('lo que traen las guías interactivas', () => {
  it('cada una tiene su figura, su PDF y un nombre que el panel puede guardar', () => {
    for (const [name, guide] of all) {
      expect(name).toMatch(/^[a-z-]{1,40}$/);
      expect([name, existsSync(`${files}/figuras/${guide.figure}.svg`), existsSync(`${files}/guias/${name}.pdf`)]).toEqual([name, true, true]);
      for (const step of guide.steps) if (step.kind === 'choose') for (const { figure } of step.options) if (figure) expect([figure, existsSync(`${files}/figuras/${figure}.svg`)]).toEqual([figure, true]);
      expect(new Set([...guide.steps.map((s) => s.title), guide.end.title]).size).toBe(guide.steps.length + 1);
    }
  });
  it('en cada conversación hay una sola buena respuesta, y no siempre en el mismo lugar', () => {
    const rounds = steps.flatMap((s) => (s.kind === 'practice' ? s.rounds : []));
    expect(rounds.map((r) => r.replies.filter((x) => x.good).length)).toEqual(rounds.map(() => 1));
    expect(new Set(rounds.map((r) => r.replies.findIndex((x) => x.good))).size).toBeGreaterThan(1);
  });
  it('cada señal de una captura tiene su explicación, y cada dato de un mensaje su casilla', () => {
    expect.hasAssertions();
    for (const step of steps) {
      if (step.kind === 'page') { expect(existsSync(`${files}/guias/${step.shot}.jpg`)).toBe(true); expect(SHOTS[step.shot as keyof typeof SHOTS].marcas).toHaveLength(step.notes.length); }
      if (step.kind === 'write') expect([...step.message.matchAll(/\{(\w+)\}/g)].map(([, id]) => id).sort()).toEqual(step.blanks.map((b) => b.id).sort());
    }
  });
  it('los videos que nombra son los de las capacitaciones', () => {
    const published = readFileSync(resolve(import.meta.dirname, '../../../guias/capacitaciones.mjs'), 'utf8');
    expect(steps.flatMap(({ video }) => (video && !published.includes(`title: '${video.title}'`) ? [video.title] : []))).toEqual([]);
  });
});

describe('las cuentas de una guía', () => {
  it('lo vendido de lunes a domingo se paga el viernes de la semana siguiente, en hora de Colombia', () => {
    // 3 de enero, domingo: a las 11 de la noche en Bogotá, en Londres ya es lunes
    for (const [now, today, paid] of [['2027-01-04T04:00:00Z', 6, 'viernes 8 de enero'], ['2027-01-04T05:00:00Z', 0, 'viernes 15 de enero'], ['2026-12-30T17:00:00Z', 2, 'viernes 8 de enero']] as const) {
      const week = twoWeeks(new Date(now));
      expect([week.today, dayName(week.days[PAY_AT]!), week.days.length]).toEqual([today, paid, 14]);
    }
  });
  it('el precio nunca baja de lo que cuesta, y empieza en una ganancia creíble', () => {
    expect([4000, 19_000, 37_000, 50_000].map((n) => priceRange(n).start - n)).toEqual([6000, 20_000, 20_000, 20_000]);
    for (const cost of [4000, 7000, 37_000]) { const { min, max, start, step } = priceRange(cost); expect([min, start > min, start < max, (start - min) % step]).toEqual([cost, true, true, 0]); }
  });
  it('arma el mensaje y dice qué falta', () => {
    const blanks = [{ id: 'a', label: 'Ciudad', placeholder: 'Cali' }, { id: 'b', label: 'Es para', placeholder: 'hogar o empresa', options: ['hogar'] }, { id: 'c', label: 'Niños', placeholder: '2', optional: true as const }];
    const text = (values: Record<string, string>) => fill('En {a}, {b}. Niños: {c}.', blanks, values).map((p) => p.text).join('');
    expect([text({}), missing(blanks, { a: '  ' })]).toEqual(['En ciudad, hogar o empresa. Niños: ninguno.', ['a', 'b']]);
    expect([text({ a: ' Cali ', b: 'hogar', c: '{a}' }), missing(blanks, { a: 'Cali', b: 'hogar' })]).toEqual(['En Cali, hogar. Niños: {a}.', []]);
  });
  it('la dirección guarda el paso y el momento del video; lo inventado no lleva a ningún lado', () => {
    const three = { steps: Array(3).fill(null) as never[] };
    expect(['#paso-2', '#paso-4', '#paso-5', '#paso-x', '', '#otra'].map((h) => stepAt(h, three))).toEqual([2, 4, 0, 0, 0, 0]);
    expect(['#t=100', '#t=', '#t=1e9', '#paso-1'].map(startAt)).toEqual([100, 0, 0, 0]);
  });
  it('lleva al video si sigue publicado', () => {
    const step = { kind: 'check', title: 'x', items: [], done: '', video: { title: 'Uno', at: 30 } } as const, course = (kind: string) => [{ slug: 'c', lessons: [{ id: '1', title: 'Uno', kind }] }];
    expect([seenIn([{ ...step, items: [] }], course('video')), seenIn([{ ...step, items: [] }], course('guide')), seenIn([{ ...step, items: [], video: undefined }], course('video'))]).toEqual([['/capacitaciones/c/1#t=30'], [null], [null]]);
  });
});
