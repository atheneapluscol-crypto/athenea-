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

/** Se ve hecho enseguida y se guarda detrás. Si el servidor no pudo, lo dice y vuelve a como estaba. */
export async function saveShown<T>(client: QueryClient, key: string, change: (data: T) => T, save: () => Promise<unknown>): Promise<boolean> {
  await client.cancelQueries({ queryKey: [key] });
  const before = client.getQueryData<T>([key]);
  client.setQueryData<T>([key], (data) => data && change(data));
  const shown = client.getQueryData<T>([key]);
  try { await inTurn(key, save); return true; }
  catch (error) {
    toast.error((error as Error).message);
    // Si después se movió otra cosa, eso se respeta: la lista de verdad ya viene en camino
    if (client.getQueryData<T>([key]) === shown) client.setQueryData<T>([key], before);
    return false;
  }
  // Con otro cambio en la fila, lo que hay en el servidor todavía es lo de antes: se pregunta al terminar el último
  finally { if (!waiting(key)) void client.invalidateQueries({ queryKey: [key] }); }
}
