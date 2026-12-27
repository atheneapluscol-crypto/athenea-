import type { LiveSession } from '@athenea/contracts';
import { describe, expect, it } from 'vitest';
import { addDays, calendarFile, canJoin, countdown, dayKey, fromField, googleCalendar, isLive, longDate, monthGrid, monthName, onDay, parseTime, platform, shiftMonth, timeRange, toField, upcoming } from '@/lib/live';

const session = (startsAt: string, minutes = 60, over: Partial<LiveSession> = {}): LiveSession => ({ id: startsAt, title: 'Vender streaming', description: null, host: null, joinUrl: null, startsAt, minutes, ...over });
const at = (iso: string) => Date.parse(iso);
// Jueves 7 de enero, 7 p. m. en Colombia: ya es viernes en UTC
const S = session('2027-01-08T00:00:00.000Z');

describe('sesiones en línea', () => {
  it('siempre en hora de Colombia', () => {
    expect([dayKey(S.startsAt), longDate(S.startsAt), timeRange(S)]).toEqual(['2027-01-07', 'Jueves 7 de enero', '7 a 8 p. m.']);
    expect(timeRange(session('2027-01-07T16:30:00Z', 90))).toBe('11:30 a. m. a 1 p. m.');
    expect(toField(S.startsAt)).toBe('2027-01-07T19:00');
    expect(at(fromField(toField(S.startsAt)))).toBe(at(S.startsAt));
  });
  it('dice cuánto falta en días de calendario, no en bloques de 24 horas', () => {
    const texts = ['2027-01-02T20:00:00-05:00', '2027-01-06T23:50:00-05:00', '2027-01-07T00:10:00-05:00', '2027-01-07T18:35:00-05:00', '2027-01-07T19:30:00-05:00'].map((now) => countdown(S, at(now)));
    expect(texts).toEqual(['En 5 días', 'Mañana a las 7 p. m.', 'Hoy a las 7 p. m.', 'Empieza en 25 min', 'En vivo ahora']);
    expect(countdown(session('2027-01-07T18:00:00Z'), at('2027-01-07T12:00:00Z'))).toBe('Hoy a la 1 p. m.');
  });
  it('se entra desde 15 minutos antes y hasta que termina; después sale de la lista', () => {
    expect(['18:44', '18:45', '19:59', '20:00'].map((t) => canJoin(S, at(`2027-01-07T${t}:00-05:00`)))).toEqual([false, true, true, false]);
    expect(isLive(S, at('2027-01-07T18:50:00-05:00'))).toBe(false);
    const later = session('2027-01-15T00:00:00Z');
    expect(upcoming([later, S], at('2027-01-07T19:59:00-05:00'))).toEqual([S, later]);
    expect(upcoming([later, S], at('2027-01-07T20:00:00-05:00'))).toEqual([later]);
  });
  it('arma el mes de lunes a domingo', () => {
    const grid = monthGrid('2027-01');
    expect([grid.indexOf('2027-01-01'), grid.filter(Boolean).length, grid.at(-1)]).toEqual([4, 31, '2027-01-31']);
    expect(monthGrid('2027-02')[0]).toBe('2027-02-01');
    expect(monthGrid('2028-02').filter(Boolean)).toHaveLength(29);
    expect([shiftMonth('2027-12', 1), shiftMonth('2027-01', -1), monthName('2027-01')]).toEqual(['2028-01', '2026-12', 'Enero 2027']);
  });
  it('se agrega a cualquier calendario, con el enlace adentro y sin que el texto rompa el archivo', () => {
    const full = session('2027-01-08T00:00:00.000Z', 90, { description: 'Precios; plazos, y objeciones\nTrae tus dudas sobre cómo ofrecer más de un servicio a la vez', joinUrl: 'https://meet.google.com/abc' });
    const google = new URL(googleCalendar(full)).searchParams;
    expect([google.get('dates'), google.get('location')]).toEqual(['20270108T000000Z/20270108T013000Z', 'https://meet.google.com/abc']);
    const file = calendarFile(full, 0);
    expect(file.split('\r\n').every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true);
    const whole = file.replaceAll('\r\n ', '');
    expect(whole).toContain('DESCRIPTION:Precios\\; plazos\\, y objeciones\\nTrae tus dudas sobre cómo ofrecer más de un servicio a la vez\\n\\nEnlace para entrar: https://meet.google.com/abc');
    expect(whole).toContain('DTSTART:20270108T000000Z\r\nDTEND:20270108T013000Z');
  });
});

describe('programar desde el panel', () => {
  it('entiende la hora como se escribe', () => {
    expect(['7 pm', '7pm', '7:15 p. m.', '7.15 PM', '12 am', '12 pm', '19:30', '7', '9', '745pm'].map(parseTime)).toEqual(['19:00', '19:00', '19:15', '19:15', '00:00', '12:00', '19:30', '07:00', '09:00', '19:45']);
    expect(['4', '4:30', '04:30', '0:15'].map(parseTime)).toEqual(['16:00', '16:30', '04:30', '00:15']);
    expect(['', 'tarde', '25', '7:75', '13 pm', '0 am', '7 x'].map(parseTime)).toEqual(Array(7).fill(null));
  });
  it('cambia de día sin mover la hora', () => {
    expect(at(onDay(S.startsAt, '2027-03-01'))).toBe(at('2027-03-01T19:00:00-05:00'));
    expect([addDays('2027-01-31', 1), addDays('2027-01-01', -1), addDays('2027-01-07', 21)]).toEqual(['2027-02-01', '2026-12-31', '2027-01-28']);
  });
  it('reconoce por dónde es la llamada', () => {
    expect(['https://meet.google.com/abc', 'https://us02web.zoom.us/j/1', 'https://www.youtube.com/live/x', 'https://salas.ejemplo.co/1', 'meet.google.com', 'https://zoom.us.malo.com/x'].map(platform)).toEqual(['Google Meet', 'Zoom', 'YouTube', 'salas.ejemplo.co', null, 'zoom.us.malo.com']);
  });
});
