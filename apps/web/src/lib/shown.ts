import type { QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

const lines = new Map<string, Promise<unknown>>();
/** Lo que guarda una misma cosa va en fila: el último cambio de la persona es también el último que llega al servidor. */
export function inTurn<T>(what: string, run: () => Promise<T>): Promise<T> {
  const mine = (lines.get(what) ?? Promise.resolve()).then(run, run);
  lines.set(what, mine);
  const done = () => { if (lines.get(what) === mine) lines.delete(what); };
  mine.then(done, done);
  return mine;
}
/** ¿Queda algo por guardar en esa fila? */
export const waiting = (what: string) => lines.has(what);

type Step = (data: unknown) => unknown;
/** Lo último que se sabe guardado, los cambios que aún no, y cómo se ve todo junto. */
const plans = new WeakMap<QueryClient, Map<string, { kept: unknown; steps: Step[]; seen: unknown }>>();

/**
 * Se ve hecho enseguida y se guarda detrás. Si el servidor no pudo, lo dice y se deshace ese cambio, no los demás.
 * `save` recibe lo guardado con este cambio encima: así, lo que otro cambio no logró guardar no se cuela en el siguiente.
 */
export async function saveShown<T>(client: QueryClient, key: string, change: (data: T) => T, save: (data: T) => Promise<unknown>): Promise<boolean> {
  await client.cancelQueries({ queryKey: [key] });
  const all = plans.get(client) ?? new Map<string, { kept: unknown; steps: Step[]; seen: unknown }>(), now = () => client.getQueryData([key]), step: Step = (data) => data && change(data as T);
  plans.set(client, all);
  const mine = all.get(key) ?? { kept: now(), steps: [], seen: now() };
  all.set(key, mine);
  // Si llegó una lista nueva, desde ahí se sigue, con lo que aún se está guardando encima: pudo salir antes de que eso llegara
  if (mine.seen !== now()) mine.kept = now();
  const show = () => { client.setQueryData([key], mine.steps.reduce((data, next) => next(data), mine.kept)); mine.seen = now(); };
  mine.steps.push(step); show();
  try {
    await inTurn(key, () => save(step(mine.kept) as T));
    mine.kept = step(mine.kept); mine.steps.splice(mine.steps.indexOf(step), 1);
    return true;
  } catch (error) {
    toast.error((error as Error).message);
    mine.steps.splice(mine.steps.indexOf(step), 1);
    // Si después llegó otra lista, esa manda
    if (now() === mine.seen) show();
    return false;
  }
  // Con otro cambio en la fila, lo que hay en el servidor todavía es lo de antes: se pregunta al terminar el último
  finally { if (!waiting(key)) { all.delete(key); void client.invalidateQueries({ queryKey: [key] }); } }
}
