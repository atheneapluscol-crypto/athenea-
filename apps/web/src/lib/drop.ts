/*
 * El cambio de tema se extiende por toda la página desde lo elegido, como el agua donde acaba de caer una gota.
 * El navegador guarda una foto de la página de antes (View Transitions) y encima se va descubriendo la nueva: un círculo
 * que crece, con ondas por dentro donde se alcanza a ver la de antes. El dibujo está en globals.css, `data-gota`.
 */
const SPREAD = 1000;

/** Desde un punto hasta la esquina más lejana de la ventana. */
export const reach = (x: number, y: number, width: number, height: number) => Math.hypot(Math.max(x, width - x), Math.max(y, height - y));

let current: ViewTransition | undefined;
/** Sin soporte del navegador, o si se pidió menos movimiento, cambia sin más. */
export async function drop(on: Element, apply: () => void) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply();
  const root = document.documentElement, box = on.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2;
  root.dataset.gota = ''; root.style.setProperty('--gota-x', `${x}px`); root.style.setProperty('--gota-y', `${y}px`);
  // La espera le da tiempo a React de pintar lo elegido antes de la segunda foto
  const change = document.startViewTransition(() => { apply(); return new Promise<void>((done) => { setTimeout(done, 40); }); });
  current = change;
  try {
    await change.ready;
    const page = { duration: SPREAD, fill: 'both', pseudoElement: '::view-transition-new(root)' } as const;
    root.animate({ '--gota-r': ['0px', `${Math.ceil(reach(x, y, window.innerWidth, window.innerHeight)) + 20}px`] }, { ...page, easing: 'cubic-bezier(0.3, 0.35, 0.35, 1)' });
    root.animate({ '--gota-onda': [0.3, 0] }, { ...page, easing: 'ease-in' });
    await change.finished;
  } catch { /* Otra elección la interrumpió, o la pestaña no estaba a la vista: el cambio ya quedó */ }
  if (current === change) { delete root.dataset.gota; root.style.removeProperty('--gota-x'); root.style.removeProperty('--gota-y'); }
}
