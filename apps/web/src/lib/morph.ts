import { flushSync } from 'react-dom';

/** Cambia la pantalla y deja que el navegador lleve las piezas de un sitio al otro. Donde no se puede, el cambio es directo. */
export function morph(change: () => void) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) change();
  else document.startViewTransition(() => flushSync(change));
}
