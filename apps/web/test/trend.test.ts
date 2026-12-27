import { expect, it } from 'vitest';
import { best, columnName, columnTick, compare, scale } from '../src/lib/trend';

it('cada columna dice qué fecha es', () => {
  expect([columnName('DAY', '2026-12-26'), columnName('WEEK', '2026-12-21'), columnName('WEEK', '2026-12-28'), columnName('MONTH', '2026-12-01')])
    .toEqual(['sábado 26 de diciembre', 'semana del 21 al 27 de diciembre', 'semana del 28 de diciembre al 3 de enero', 'diciembre de 2026']);
  expect([columnTick('DAY', '2026-12-01'), columnTick('MONTH', '2026-12-01')]).toEqual(['1 dic', 'dic']);
});
it('el eje va en números redondos y siempre alcanza', () => {
  expect([scale(0), scale(3), scale(23), scale(140)].map((s) => s.ticks)).toEqual([[0, 1], [0, 1, 2, 3], [0, 10, 20, 30], [0, 50, 100, 150]]);
  for (let peak = 0; peak < 3000; peak += 7) { const { max, ticks } = scale(peak); expect(max >= peak && ticks.every(Number.isInteger) && ticks.length <= 6).toBe(true); }
});
it('compara con el periodo anterior, y sin nada antes no inventa', () => {
  expect(compare({ total: 59, previous: 50 }, 'DAY')).toEqual({ up: true, text: '18 % más que en los 30 días anteriores' });
  expect(compare({ total: 5, previous: 10 }, 'MONTH')).toEqual({ up: false, text: '50 % menos que en los 12 meses anteriores' });
  expect(compare({ total: 1267, previous: 53 }, 'MONTH')).toEqual({ up: null, text: '53 en los 12 meses anteriores' });
  expect([compare({ total: 5, previous: 5 }, 'WEEK')?.up, compare({ total: 5, previous: 0 }, 'DAY')]).toEqual([null, null]);
});
it('la mejor columna es la más reciente de las más altas, y sin consultas no hay', () => {
  expect(best([{ from: 'a', count: 4 }, { from: 'b', count: 4 }, { from: 'c', count: 1 }])?.from).toBe('b');
  expect(best([{ from: 'a', count: 0 }])).toBeUndefined();
});
