/*
 * El cambio de tema cae como una gota de agua sobre lo elegido y se extiende por toda la página.
 * El navegador guarda una foto de la página de antes (View Transitions) y encima se va descubriendo la nueva: un círculo
 * que crece, con ondas por dentro donde se alcanza a ver la de antes. El dibujo está en globals.css, `data-gota`.
 */
const FALL = 240, SPREAD = 1000, HEIGHT = 84;

/** Desde un punto hasta la esquina más lejana de la ventana. */
export const reach = (x: number, y: number, width: number, height: number) => Math.hypot(Math.max(x, width - x), Math.max(y, height - y));

let current: ViewTransition | undefined;
/** Sin soporte del navegador, o si se pidió menos movimiento, cambia sin más. */
export async function drop(on: Element, apply: () => void) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply();
  const root = document.documentElement, box = on.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2;
  // La gota solo está en la foto de antes: así no queda nada que limpiar en la página
  const water = Object.assign(document.createElement('span'), { className: 'gota' });
  water.style.cssText = `left:${x}px;top:${y - HEIGHT}px`;
  for (const old of document.querySelectorAll('.gota')) old.remove();
  document.body.append(water);
  root.dataset.gota = ''; root.style.setProperty('--gota-x', `${x}px`); root.style.setProperty('--gota-y', `${y}px`);
  // La espera le da tiempo a React de pintar lo elegido antes de la segunda foto
  const change = document.startViewTransition(() => { water.remove(); apply(); return new Promise<void>((done) => { setTimeout(done, 40); }); });
  current = change;
  try {
    await change.ready;
    root.animate([{ translate: '0 0', scale: '1 1', opacity: 1 }, { translate: `0 ${HEIGHT - 4}px`, scale: '0.9 1.15', opacity: 1, offset: 0.92 }, { translate: `0 ${HEIGHT}px`, scale: '1.9 0.3', opacity: 0 }], { duration: FALL + 40, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)', fill: 'both', pseudoElement: '::view-transition-old(gota)' });
    const page = { duration: SPREAD, delay: FALL, fill: 'both', pseudoElement: '::view-transition-new(root)' } as const;
    root.animate({ '--gota-r': ['0px', `${Math.ceil(reach(x, y, window.innerWidth, window.innerHeight)) + 20}px`] }, { ...page, easing: 'cubic-bezier(0.3, 0.35, 0.35, 1)' });
    root.animate({ '--gota-onda': [0.3, 0] }, { ...page, easing: 'ease-in' });
    await change.finished;
  } catch { /* Otra elección la interrumpió, o la pestaña no estaba a la vista: el cambio ya quedó */ }
  if (current === change) { delete root.dataset.gota; root.style.removeProperty('--gota-x'); root.style.removeProperty('--gota-y'); }
}
