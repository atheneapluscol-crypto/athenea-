import type { SurveyQuestion } from '@athenea/contracts';
import { useCallback, useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import { api } from './api';

/**
 * Lo que este navegador ya vio. `visitor` es un número al azar: deja contar personas sin saber quiénes son.
 * Sin memoria del navegador no se cuenta nada, para no sumar a la misma persona en cada visita.
 */
interface Kept { visitor: string; seen: string[]; answered: string[] }
const KEY = 'athenea-visto', EVENT = 'athenea:visto', NONE = '';
const strings = (list: unknown) => (Array.isArray(list) ? list.filter((x) => typeof x === 'string') : []);

/** Con números de verdad al azar también donde no hay https, como en una prueba en la red de la casa. */
export function randomId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40; b[8] = (b[8]! & 0x3f) | 0x80;
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}

export function parseKept(raw: string | null): Kept | null {
  try {
    const kept = JSON.parse(raw ?? 'null') as Partial<Kept> | null;
    return kept && typeof kept.visitor === 'string' && /^[\da-f-]{36}$/.test(kept.visitor) ? { visitor: kept.visitor, seen: strings(kept.seen), answered: strings(kept.answered) } : null;
  } catch { return null; }
}
const read = () => { try { return localStorage.getItem(KEY) ?? NONE; } catch { return NONE; } };
function keep(change: (kept: Kept) => Partial<Kept>): Kept | null {
  try {
    const kept = parseKept(read()) ?? { visitor: randomId(), seen: [], answered: [] }, next = { ...kept, ...change(kept) };
    localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(EVENT));
    return next;
  } catch { return null; }
}

const sent = new Set<string>();
/** Avisa que se abrió o que se terminó. Una vez por página: si falla, a quien aprende no le importa. */
export function mark(lesson: string, done = false) {
  if (sent.has(`${lesson}${done}`)) return;
  sent.add(`${lesson}${done}`);
  const kept = keep(({ seen }) => (done && !seen.includes(lesson) ? { seen: [...seen, lesson].slice(-500) } : {}));
  if (kept) api(`/training/lessons/${lesson}/visit`, { method: 'POST', body: { visitor: kept.visitor, done } }).catch(() => undefined);
}

export async function sendSurvey(course: string, answers: Record<string, string | number>) {
  const kept = keep(() => ({}));
  await api(`/training/courses/${course}/survey`, { method: 'POST', body: { visitor: kept?.visitor ?? randomId(), answers } });
  keep(({ answered }) => ({ answered: [...new Set([...answered, course])] }));
}

const listen = (update: () => void) => { window.addEventListener(EVENT, update); window.addEventListener('storage', update); return () => { window.removeEventListener(EVENT, update); window.removeEventListener('storage', update); }; };
/** Ya dejó sus datos en Únete: se le abren las capacitaciones. Sin cuentas, lo recuerda su navegador; en otro equipo entra con su cédula (`Already`). */
export const MEMBER = 'athenea-registro';
let member = false;
const isMember = () => { try { return localStorage.getItem(MEMBER) !== null; } catch { return member; } };
/** null mientras no se sabe: la página se sirve igual para todos. */
export const useMember = () => useSyncExternalStore<boolean | null>(listen, isMember, () => null);
export function joined() { member = true; document.documentElement.dataset.member = ''; try { localStorage.setItem(MEMBER, '1'); } catch { /* Sin memoria, dura lo que dure la visita */ } window.dispatchEvent(new Event(EVENT)); }
export const useKept = () => parseKept(useSyncExternalStore(listen, read, () => NONE));

/** Sigue adelante sin haberla terminado, por decisión de quien mira: solo lo sabe su navegador, no cuenta como vista. */
export const pass = (lesson: string) => { keep(({ seen }) => ({ seen: [...new Set([...seen, lesson])].slice(-500) })); };

/** Terminó quien acabó la última pieza o ya las vio todas, en el orden que quiera. */
export const finished = ({ lessons }: { lessons: { id: string }[] }, kept: Pick<Kept, 'seen'> | null): boolean => Boolean(kept && lessons.length && (kept.seen.includes(lessons.at(-1)!.id) || lessons.every((l) => kept.seen.includes(l.id))));
/** Se pregunta una sola vez, a quien terminó. */
export const ready = (course: { id: string; lessons: { id: string }[]; survey: SurveyQuestion[] }, kept: Pick<Kept, 'seen' | 'answered'> | null): boolean =>
  course.survey.length > 0 && finished(course, kept) && !kept!.answered.includes(course.id);

/** Se da por visto con el 90 %: casi nadie se queda a la despedida. */
const ENOUGH = 0.9;
/** Lo que cuenta el reproductor de YouTube o el de Bunny: por dónde va, de cuánto. `at` es null cuando no lo dice, que no es lo mismo que ir en 0. */
export function playback(data: unknown): { at: number | null; total: number; ended: boolean } | null {
  let message: { event?: string; info?: { currentTime?: number; duration?: number; playerState?: number }; value?: { seconds?: number; duration?: number } };
  try { message = (typeof data === 'string' ? JSON.parse(data) : data) as typeof message; } catch { return null; }
  if (!message || typeof message !== 'object') return null;
  const { info, value } = message;
  if (info && typeof info === 'object') return { at: info.currentTime ?? null, total: info.duration ?? 0, ended: info.playerState === 0 };
  if (message.event === 'ended') return { at: null, total: 0, ended: true };
  return message.event === 'timeupdate' && value ? { at: value.seconds ?? null, total: value.duration ?? 0, ended: false } : null;
}

/** Lleva el video a un momento y lo deja andando. Cada reproductor atiende lo suyo y deja pasar lo del otro. */
function seek(frame: HTMLIFrameElement | null, seconds: number) {
  const youtube = { event: 'command', id: 'athenea', channel: 'widget' }, bunny = { context: 'player.js', version: '0.0.11' };
  for (const message of [{ ...youtube, func: 'seekTo', args: [seconds, true] }, { ...youtube, func: 'playVideo', args: [] }, { ...bunny, method: 'setCurrentTime', value: seconds }, { ...bunny, method: 'play' }]) frame?.contentWindow?.postMessage(JSON.stringify(message), '*');
}

/** Oye al reproductor sin cargar nada más: los dos hablan por mensajes. Se saluda varias veces porque no avisa cuándo está listo. Devuelve cómo llevarlo a otro momento. */
export function usePlayback(frame: RefObject<HTMLIFrameElement | null>, on: boolean, tell: { watched?: () => void; ended?: () => void; total?: (seconds: number) => void; at?: (seconds: number) => void }) {
  const latest = useRef(tell), started = useRef(false);
  // A qué momento se le pidió ir, mientras llega: hasta entonces, lo que cuente es de antes
  const going = useRef<{ to: number; until: number } | null>(null);
  useEffect(() => { latest.current = tell; });
  const go = useCallback((to: number) => { going.current = { to, until: started.current ? Date.now() + 2_000 : Infinity }; seek(frame.current, to); }, [frame]);
  useEffect(() => {
    if (!on) return;
    started.current = false; going.current = null;
    let heard = false, last = 0, watched = 0, known = 0;
    const hello = () => {
      const to = frame.current?.contentWindow;
      to?.postMessage(JSON.stringify({ event: 'listening', id: 'athenea', channel: 'widget' }), '*');
      for (const value of ['timeupdate', 'ended']) to?.postMessage(JSON.stringify({ context: 'player.js', version: '0.0.11', method: 'addEventListener', value, listener: value }), '*');
    };
    const hear = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      const now = playback(e.data);
      if (!now) return;
      heard = true;
      if (now.total && now.total !== known) { known = now.total; latest.current.total?.(now.total); }
      // Solo suma lo que de verdad pasó en pantalla. Llegar al final siempre lo termina: si no, quien adelantó un poco quedaría atascado
      const at = now.at ?? last, step = at - last;
      if (step > 0 && step < 3) watched += step;
      if (now.at !== null) {
        // En 0 puede estar todavía cargando: anda desde que se mueve
        const first = at > 0 && !started.current, { to = 0, until = 0 } = going.current ?? {};
        last = at; started.current ||= first;
        if (Date.now() >= until || (at > to - 0.5 && at < to + 3)) { going.current = null; latest.current.at?.(at); }
        // Se le pidió cuando todavía cargaba, y no alcanzó a oír
        else if (first) go(to);
      }
      if (now.ended || (known && watched >= known * 0.5 && at >= known * ENOUGH)) latest.current.watched?.();
      if (now.ended) latest.current.ended?.();
    };
    hello();
    const timer = setInterval(() => { if (heard) clearInterval(timer); else hello(); }, 500);
    window.addEventListener('message', hear);
    return () => { clearInterval(timer); window.removeEventListener('message', hear); };
  }, [on, frame, go]);
  return go;
}
