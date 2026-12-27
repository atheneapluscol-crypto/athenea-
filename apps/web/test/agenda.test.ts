import { describe, expect, it } from 'vitest';
import { daysOf, drawn, isDay, lanes, movedTo, rangeTitle, stepDay, stretched, tapped, weekStart } from '@/lib/agenda';

describe('calendario del panel', () => {
  it('arma el mes en semanas completas, la semana de lunes a domingo y tres días en celular', () => {
    const month = daysOf('mes', '2027-01-15');
    expect([month.length % 7, month[0], month.at(-1)]).toEqual([0, '2026-12-28', '2027-01-31']);
    expect([daysOf('mes', '2026-12-15', false, '2026-12-27').at(-1), daysOf('mes', '2026-12-15', false, '2026-12-10').at(-1)]).toEqual(['2027-01-10', '2027-01-03']);
    expect([daysOf('semana', '2027-01-03')[0], daysOf('semana', '2027-01-03').at(-1)]).toEqual(['2026-12-28', '2027-01-03']);
    expect(daysOf('semana', '2027-01-31', true)).toEqual(['2027-01-31', '2027-02-01', '2027-02-02']);
    expect([weekStart('2027-01-04'), weekStart('2027-01-10')]).toEqual(['2027-01-04', '2027-01-04']);
  });
  it('avanza y retrocede sin saltarse meses cortos', () => {
    expect([stepDay('mes', '2027-01-31', 1), stepDay('mes', '2027-01-15', -1), stepDay('semana', '2027-01-04', 1), stepDay('semana', '2027-01-04', 1, true), stepDay('dia', '2027-01-01', -1)]).toEqual(['2027-02-28', '2026-12-15', '2027-01-11', '2027-01-07', '2026-12-31']);
  });
  it('dice qué días se están viendo', () => {
    const title = (view: 'mes' | 'semana' | 'dia', day: string) => rangeTitle(view, daysOf(view, day), day);
    expect([title('mes', '2027-01-05'), title('semana', '2027-01-05'), title('semana', '2026-12-31'), title('dia', '2027-01-05')]).toEqual(['Enero 2027', '4 a 10 de enero de 2027', '28 de diciembre a 3 de enero', 'Martes 5 de enero']);
  });
  it('lo que se cruza va en columnas y lo demás ocupa todo el ancho', () => {
    expect(lanes([{ from: 600, to: 660 }, { from: 630, to: 700 }, { from: 660, to: 720 }, { from: 720, to: 780 }])).toEqual([{ lane: 0, of: 2 }, { lane: 1, of: 2 }, { lane: 0, of: 2 }, { lane: 0, of: 1 }]);
    expect(lanes([])).toEqual([]);
    expect(lanes([{ from: 0, to: 60 }, { from: 0, to: 60 }, { from: 0, to: 60 }]).map((l) => l.lane)).toEqual([0, 1, 2]);
  });
  it('arrastrar cae de a 15 minutos y nunca se sale del día', () => {
    const slot = { day: '2027-01-05', time: '19:00', minutes: 60 };
    expect(movedTo(slot, '2027-01-06', 607, 20)).toEqual({ day: '2027-01-06', time: '09:45', minutes: 60 });
    expect([movedTo(slot, slot.day, -50).time, movedTo(slot, slot.day, 5000).time]).toEqual(['00:00', '23:45']);
    expect([stretched(slot, 1232).minutes, stretched(slot, 0).minutes, stretched(slot, 9999).minutes]).toEqual([90, 15, 300]);
    expect(drawn('2027-01-05', 670, 610)).toEqual({ day: '2027-01-05', time: '10:00', minutes: 75 });
    expect(drawn('2027-01-05', 600, 600).minutes).toBe(15);
    expect([tapped('2027-01-05', 629, 45).time, tapped('2027-01-05', 1439, 45).time]).toEqual(['10:00', '23:30']);
  });
  it('de la dirección solo acepta fechas que existen', () => { expect(['2027-01-05', '2027-02-30', 'hoy', '', null].map(isDay)).toEqual([true, false, false, false, false]); });
});
