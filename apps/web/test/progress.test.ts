import { describe, expect, it } from 'vitest';
import { finished, parseKept, playback, randomId, ready } from '../src/lib/progress';

const question = { id: 'a', kind: 'scale' as const, text: '¿Sirvió?' };
const course = { id: 'c', lessons: [{ id: 'uno' }, { id: 'dos' }, { id: 'tres' }], survey: [question] };
const kept = (seen: string[], answered: string[] = []) => ({ seen, answered });

describe('lo que ya se vio', () => {
  it('el número de quien mira es válido y no se repite', () => {
    const ids = Array.from({ length: 200 }, randomId);
    expect(new Set(ids).size).toBe(200);
    expect(ids.every((id) => /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(id))).toBe(true);
  });
  it('una memoria dañada se empieza de nuevo', () => {
    const visitor = randomId();
    for (const bad of [null, '', '{', '5', '[]', '{"visitor":"ana"}']) expect(parseKept(bad)).toBeNull();
    expect(parseKept(JSON.stringify({ visitor, seen: ['a', 3], answered: 'x' }))).toEqual({ visitor, seen: ['a'], answered: [] });
  });
  it('termina con la última o con todas, haya preguntas o no', () => {
    expect([finished(course, null), finished(course, kept(['uno', 'dos'])), finished(course, kept(['tres'])), finished({ lessons: [] }, kept([]))]).toEqual([false, false, true, false]);
  });
  it('pregunta al terminar la última o todas, una sola vez', () => {
    expect([ready(course, null), ready(course, kept(['uno'])), ready(course, kept(['uno', 'dos']))]).toEqual([false, false, false]);
    expect([ready(course, kept(['tres'])), ready(course, kept(['tres', 'dos', 'uno']))]).toEqual([true, true]);
    expect([ready(course, kept(['tres'], ['c'])), ready({ ...course, survey: [] }, kept(['tres'])), ready({ ...course, lessons: [] }, kept([]))]).toEqual([false, false, false]);
  });
});

describe('por dónde va el video', () => {
  it('entiende a YouTube y a Bunny', () => {
    expect(playback('{"event":"infoDelivery","info":{"currentTime":12.5,"duration":60}}')).toEqual({ at: 12.5, total: 60, ended: false });
    expect(playback('{"event":"infoDelivery","info":{"playerState":0}}')).toEqual({ at: null, total: 0, ended: true });
    expect(playback('{"context":"player.js","event":"timeupdate","value":{"seconds":3,"duration":9}}')).toEqual({ at: 3, total: 9, ended: false });
    expect(playback({ context: 'player.js', event: 'ended' })).toEqual({ at: null, total: 0, ended: true });
  });
  it('ir en el comienzo no es lo mismo que no decir por dónde va', () => {
    expect([playback({ event: 'infoDelivery', info: { currentTime: 0 } })?.at, playback({ event: 'timeupdate', value: { seconds: 0, duration: 9 } })?.at]).toEqual([0, 0]);
    expect([playback({ event: 'infoDelivery', info: { duration: 60 } })?.at, playback({ event: 'timeupdate', value: {} })?.at]).toEqual([null, null]);
  });
  it('ignora los mensajes de otros', () => { for (const other of ['hola', '5', 'null', null, undefined, {}, '{"event":"ready"}']) expect(playback(other)).toBeNull(); });
});
