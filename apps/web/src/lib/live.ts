import type { LiveSession } from '@athenea/contracts';
import { clock } from './copy';

/** Todo va en hora de Colombia, esté donde esté quien mira. Allá no cambia en el año: siempre son cinco horas menos. */
const OFFSET = 5 * 3_600_000, MINUTE = 60_000, DAY = 86_400_000;
/** Desde cuándo se puede entrar. */
const DOORS = 15 * MINUTE;
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

type Timed = Pick<LiveSession, 'startsAt' | 'minutes'>;
const local = (at: number | string) => new Date(new Date(at).getTime() - OFFSET);
const start = (s: Timed) => new Date(s.startsAt).getTime();
const end = (s: Timed) => start(s) + s.minutes * MINUTE;

/** El día, "2027-01-07". */
export const dayKey = (at: number | string) => local(at).toISOString().slice(0, 10);
export const dateParts = (at: number | string) => { const d = local(at); return { day: d.getUTCDate(), weekday: WEEKDAYS[d.getUTCDay()]!, month: MONTHS[d.getUTCMonth()]! }; };
/** "Jueves 7 de enero" */
export const longDate = (at: number | string) => { const { weekday, day, month } = dateParts(at); return upper(`${weekday} ${day} de ${month}`); };
const time = (at: number) => clock(local(at).toISOString().slice(11, 16));
/** "7 a 8:30 p. m.": el a. m. o p. m. se dice una vez si es el mismo. */
export function timeRange(s: Timed): string {
  const from = time(start(s)), to = time(end(s));
  return `${from.slice(-5) === to.slice(-5) ? from.slice(0, -6) : from} a ${to}`;
}

export const upcoming = <T extends Timed>(sessions: T[], now: number): T[] => sessions.filter((s) => end(s) > now).sort((a, b) => start(a) - start(b));
export const isLive = (s: Timed, now: number) => start(s) <= now && now < end(s);
export const canJoin = (s: Timed, now: number) => now >= start(s) - DOORS && now < end(s);

/** "Empieza en 25 min", "Hoy a las 7 p. m.", "Mañana a las 7 p. m.", "En 5 días". */
export function countdown(s: Timed, now: number): string {
  if (isLive(s, now)) return 'En vivo ahora';
  const left = start(s) - now;
  if (left < 60 * MINUTE) return `Empieza en ${Math.max(1, Math.ceil(left / MINUTE))} min`;
  const days = Math.round((Date.parse(dayKey(s.startsAt)) - Date.parse(dayKey(now))) / DAY);
  return days <= 1 ? `${days ? 'Mañana' : 'Hoy'} a la${/^1\b/.test(time(start(s))) ? '' : 's'} ${time(start(s))}` : `En ${days} días`;
}

export const monthOf = (day: string) => day.slice(0, 7);
export const monthName = (month: string) => { const [y, m] = month.split('-').map(Number); return `${upper(MONTHS[m! - 1]!)} ${y}`; };
export const shiftMonth = (month: string, by: number) => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y!, m! - 1 + by, 1)).toISOString().slice(0, 7); };
/** Los días del mes, de lunes a domingo; null donde el mes aún no empieza. */
export function monthGrid(month: string): (string | null)[] {
  const first = new Date(`${month}-01T00:00:00Z`), count = Math.round((Date.parse(`${shiftMonth(month, 1)}-01T00:00:00Z`) - first.getTime()) / DAY);
  return [...Array<null>((first.getUTCDay() + 6) % 7).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
}

const stamp = (at: number) => `${new Date(at).toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
const details = (s: LiveSession) => [s.description, s.host && `Con ${s.host}`, s.joinUrl && `Enlace para entrar: ${s.joinUrl}`].filter(Boolean).join('\n\n');

export const googleCalendar = (s: LiveSession) => `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: `${s.title} · ATHENEA+`, dates: `${stamp(start(s))}/${stamp(end(s))}`, details: details(s), ...(s.joinUrl ? { location: s.joinUrl } : {}) })}`;

/** Para iPhone, Outlook y los demás. Avisa media hora antes. */
export function calendarFile(s: LiveSession, now: number): string {
  const safe = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ATHENEA+//Capacitaciones//ES', 'BEGIN:VEVENT', `UID:${s.id}@athenea`, `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(start(s))}`, `DTEND:${stamp(end(s))}`, `SUMMARY:${safe(`${s.title} · ATHENEA+`)}`, `DESCRIPTION:${safe(details(s))}`, ...(s.joinUrl ? [`LOCATION:${safe(s.joinUrl)}`] : []),
    'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', `DESCRIPTION:${safe(s.title)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR',
    // El formato parte los renglones de más de 75 bytes; el siguiente empieza con un espacio
  ].map((line) => line.replace(/[^]{1,36}/gu, (part, at: number) => (at ? `\r\n ${part}` : part))).join('\r\n') + '\r\n';
}

/** Para el campo de fecha y hora del panel, que no sabe de zonas horarias: siempre se escribe en hora de Colombia. */
export const toField = (iso: string) => local(iso).toISOString().slice(0, 16);
export const fromField = (value: string) => `${value}:00-05:00`;

/** "7 pm", "19:30", "7.15 p. m." o "745pm" -> "19:00", "19:30"… Sin a. m. ni p. m., de 1 a 6 es por la tarde: nadie capacita de madrugada. */
export function parseTime(text: string): string | null {
  const found = /^(\d{1,2})(?:[:.h ]?([0-5]\d))?\s*(?:([ap])\.?\s*m?\.?)?$/i.exec(text.trim());
  if (!found) return null;
  const half = found[3]?.toLowerCase(), minutes = found[2] ?? '00';
  let hour = Number(found[1]);
  if (hour > 23 || (half && (hour < 1 || hour > 12))) return null;
  if (half) hour = (hour % 12) + (half === 'p' ? 12 : 0);
  else if (hour >= 1 && hour <= 6 && found[1]!.length === 1) hour += 12;
  return `${String(hour).padStart(2, '0')}:${minutes}`;
}
/** "7 p. m." */
export const timeName = (value: string) => clock(value);
export const addDays = (day: string, by: number) => new Date(Date.parse(day) + by * DAY).toISOString().slice(0, 10);
/** La misma sesión otro día, a la misma hora. */
export const onDay = (iso: string, day: string) => fromField(`${day}T${toField(iso).slice(11)}`);

/** Por dónde es la llamada, para confirmar que se pegó el enlace que era. */
export function platform(url: string): string | null {
  let host: string;
  try { host = new URL(url.trim()).hostname.replace(/^www\./, ''); } catch { return null; }
  const known: [RegExp, string][] = [[/(^|\.)meet\.google\.com$/, 'Google Meet'], [/(^|\.)zoom\.(us|com)$/, 'Zoom'], [/(^|\.)teams\.(microsoft|live)\.com$/, 'Microsoft Teams'], [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'], [/(^|\.)(facebook\.com|fb\.watch)$/, 'Facebook'], [/(^|\.)instagram\.com$/, 'Instagram']];
  return known.find(([is]) => is.test(host))?.[1] ?? host;
}
