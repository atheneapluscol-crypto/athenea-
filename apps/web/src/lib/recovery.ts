const KEY = 'recarga-por-fallo';
/** Con menos de esto entre dos recargas, el fallo no se arregla recargando: se muestra el mensaje. */
const PAUSE = 30_000;

type Memory = Pick<Storage, 'getItem' | 'setItem'>;
/** ¿Vale la pena recargar solos? Una vez cada tanto. Si el navegador no deja anotarlo, no: sería un ciclo. */
export function mayReload(memory: () => Memory, now = Date.now()): boolean {
  try {
    const store = memory();
    if (now - Number(store.getItem(KEY) ?? 0) < PAUSE) return false;
    store.setItem(KEY, String(now));
    return store.getItem(KEY) === String(now);
  } catch { return false; }
}

/** Recarga en cuanto el sitio responda. Si no responde, deja a la persona en la página y no en la del navegador. */
export async function reloadWhenUp(tries = 3, wait = 1200, send: typeof fetch = fetch, reload = () => window.location.reload()): Promise<boolean> {
  for (let i = 0; i < tries; i++) {
    if (i) await new Promise((r) => setTimeout(r, wait));
    const up = await send('/icon.png', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(5000) }).then((r) => r.ok, () => false);
    if (up) { reload(); return true; }
  }
  return false;
}

/** Lo que se anota de un fallo: nada de quien visita, ni lo que buscaba. */
export const failure = (error: Error & { digest?: string }, path: string) => JSON.stringify({ path: path.slice(0, 200), message: `${error.name}: ${error.message}`.slice(0, 500), digest: error.digest, stack: error.stack?.split('\n').slice(1, 6).map((l) => l.trim().slice(0, 200)) });
