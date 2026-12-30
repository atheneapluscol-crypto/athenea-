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
/** Lo último que llegó del servidor, los cambios hechos desde que empezó la fila, y cómo se ve todo junto. */
interface Plan { kept: unknown; steps: Step[]; seen: unknown }
const plans = new WeakMap<QueryClient, Map<string, Plan>>();

/**
 * Se ve hecho enseguida y se guarda detrás. Si el servidor no pudo, lo dice y se deshace ese cambio, no los demás.
 * `save` recibe lo último que llegó del servidor con los cambios de la fila hasta este, sin los que fallaron. Un cambio puede
 * aplicarse sobre una lista que ya lo trae: por eso `change` dice cómo queda, no cuánto se mueve.
 */
export async function saveShown<T>(client: QueryClient, key: string, change: (data: T) => T, save: (data: T) => Promise<unknown>): Promise<boolean> {
  await client.cancelQueries({ queryKey: [key] });
  const all = plans.get(client) ?? new Map<string, Plan>(), now = () => client.getQueryData([key]), step: Step = (data) => data && change(data as T);
  plans.set(client, all);
  const plan = all.get(key) ?? { kept: now(), steps: [], seen: now() };
  all.set(key, plan);
  /** La lista también se pregunta sola cada tanto: si llegó otra, los cambios van sobre esa. */
  const upTo = (steps: Step[]) => { if (plan.seen !== now()) plan.kept = plan.seen = now(); return steps.reduce((data, next) => next(data), plan.kept); };
  const show = () => { client.setQueryData([key], upTo(plan.steps)); plan.seen = now(); };
  plan.steps.push(step); show();
  let ok = true;
  try { await inTurn(key, () => save(upTo(plan.steps.slice(0, plan.steps.indexOf(step) + 1)) as T)); }
  catch (error) { ok = false; toast.error((error as Error).message); plan.steps.splice(plan.steps.indexOf(step), 1); }
  show();
  // Con otro cambio en la fila, lo que hay en el servidor todavía es lo de antes: se pregunta al terminar el último
  if (!waiting(key)) { all.delete(key); void client.invalidateQueries({ queryKey: [key] }); }
  return ok;
}
