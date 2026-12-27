import type { AdminLiveSession, Task } from '@athenea/contracts';
import { addDays, dateParts, dayKey, fromField, longDate, monthGrid, monthName, monthOf, shiftMonth, toField } from './live';

/** El calendario del panel. Los días son "2027-01-05" y las horas "19:00", siempre de Colombia. */
export const VIEWS = ['mes', 'semana', 'dia'] as const;
export type View = (typeof VIEWS)[number];
/** Cuándo y cuánto. Sin hora: de todo el día. */
export interface Slot { day: string; time: string | null; minutes: number }
export type Item = Slot & { key: string; title: string } & ({ kind: 'session'; session: AdminLiveSession } | { kind: 'task'; task: Task });

/** De a cuánto se mueve algo al arrastrarlo. */
export const SNAP = 15;
const FULL = 24 * 60, TASK = 30;
export const noon = (day: string) => fromField(`${day}T12:00`);
export const isDay = (text: string | null): text is string => Boolean(text && /^\d{4}-\d\d-\d\d$/.test(text) && !Number.isNaN(Date.parse(text)) && new Date(text).toISOString().startsWith(text));
export const toMinutes = (time: string) => { const [h, m] = time.split(':').map(Number); return h! * 60 + m!; };
export const toTime = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
export const startOf = (slot: Pick<Slot, 'day' | 'time'>) => fromField(`${slot.day}T${slot.time ?? '00:00'}`);

export const sessionItem = (s: AdminLiveSession): Item => ({ kind: 'session', key: s.id, title: s.title, day: dayKey(s.startsAt), time: toField(s.startsAt).slice(11), minutes: s.minutes, session: s });
export const taskItem = (t: Task): Item => ({ kind: 'task', key: t.id, title: t.title, day: t.day, time: t.time, minutes: TASK, task: t });
/** Primero lo de todo el día, y luego por hora. */
export const byTime = (a: Pick<Item, 'time' | 'title'>, b: Pick<Item, 'time' | 'title'>) => (a.time ?? '').localeCompare(b.time ?? '') || a.title.localeCompare(b.title);

export const weekStart = (day: string) => addDays(day, -((new Date(day).getUTCDay() + 6) % 7));
/** Los días a la vista. En una pantalla angosta la semana va de a tres días. Con `today`, a fin de mes va una semana más, que es la que se está programando. */
export function daysOf(view: View, day: string, narrow = false, today?: string): string[] {
  if (view === 'dia') return [day];
  if (view === 'semana') { const from = narrow ? day : weekStart(day); return Array.from({ length: narrow ? 3 : 7 }, (_, i) => addDays(from, i)); }
  const from = weekStart(`${monthOf(day)}-01`), cells = monthGrid(monthOf(day)).length;
  const more = today && monthOf(today) === monthOf(day) && monthOf(addDays(today, 7)) !== monthOf(day) && Math.ceil(cells / 7) < 6 ? 7 : 0;
  return Array.from({ length: Math.ceil(cells / 7) * 7 + more }, (_, i) => addDays(from, i));
}
/** El día al que se llega con las flechas. De un mes a otro conserva el número, si existe. */
export function stepDay(view: View, day: string, by: number, narrow = false): string {
  if (view !== 'mes') return addDays(day, by * (view === 'dia' ? 1 : narrow ? 3 : 7));
  const month = shiftMonth(monthOf(day), by), last = monthGrid(month).at(-1)!;
  return `${month}${day.slice(7)}` > last ? last : `${month}${day.slice(7)}`;
}
export function rangeTitle(view: View, days: string[], day: string): string {
  if (view === 'mes') return monthName(monthOf(day));
  const [a, b] = [days[0]!, days.at(-1)!], from = dateParts(noon(a)), to = dateParts(noon(b));
  if (view === 'dia') return longDate(noon(day));
  return from.month === to.month ? `${from.day} a ${to.day} de ${to.month} de ${b.slice(0, 4)}` : `${from.day} de ${from.month} a ${to.day} de ${to.month}`;
}

/** Reparte lo que se cruza en columnas, para que nada tape a nada. `of` es cuántas columnas hay en ese cruce. */
export function lanes(blocks: { from: number; to: number }[]): { lane: number; of: number }[] {
  const out = blocks.map(() => ({ lane: 0, of: 1 })), order = blocks.map((_, i) => i).sort((a, b) => blocks[a]!.from - blocks[b]!.from || blocks[b]!.to - blocks[a]!.to);
  let group: number[] = [], ends: number[] = [];
  const close = () => { for (const i of group) out[i]!.of = ends.length; group = []; ends = []; };
  for (const i of order) {
    const { from, to } = blocks[i]!;
    if (ends.length && ends.every((end) => end <= from)) close();
    const free = ends.findIndex((end) => end <= from), lane = free < 0 ? ends.length : free;
    ends[lane] = to; out[i]!.lane = lane; group.push(i);
  }
  close();
  return out;
}

const snap = (minutes: number) => Math.round(minutes / SNAP) * SNAP;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
/** Mover: la parte que se agarró sigue bajo el cursor. */
export const movedTo = (slot: Slot, day: string, at: number, grab = 0): Slot => ({ ...slot, day, time: toTime(clamp(snap(at - grab), 0, FULL - SNAP)) });
/** Estirar desde abajo. */
export const stretched = (slot: Slot, at: number): Slot => { const from = toMinutes(slot.time!); return { ...slot, minutes: clamp(snap(at) - from, SNAP, Math.min(600, FULL - from)) }; };
/** Trazar un rato nuevo, hacia abajo o hacia arriba. */
export function drawn(day: string, from: number, to: number): Slot {
  const start = clamp(Math.floor(Math.min(from, to) / SNAP) * SNAP, 0, FULL - SNAP), end = clamp(Math.ceil(Math.max(from, to) / SNAP) * SNAP, start + SNAP, Math.min(FULL, start + 600));
  return { day, time: toTime(start), minutes: end - start };
}
/** Un toque en la cuadrícula cae en la media hora de ese punto. */
export const tapped = (day: string, at: number, minutes: number): Slot => ({ day, time: toTime(clamp(Math.floor(at / 30) * 30, 0, FULL - 30)), minutes });
