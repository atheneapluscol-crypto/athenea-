/*
 * El cambio de tema llega como una ola: nace donde se eligió y barre la página hasta la última esquina.
 * El navegador guarda una foto de la página de antes y otra de la nueva (View Transitions); aquí solo se recorta cada una
 * con el borde de la ola. Lo que queda entre las dos es la cresta.
 */
const DURATION = 950, FRAMES = 24, POINTS = 120, CREST = 0.06;

export interface Pool { x: number; y: number; width: number; height: number }
/** Hasta la esquina más lejana. */
export const reach = ({ x, y, width, height }: Pool) => Math.hypot(Math.max(x, width - x), Math.max(y, height - y));

/** El borde: un círculo con ondas que crecen con él y se mecen mientras avanza. `t` va de 0 a 1. */
export function edge({ x, y }: Pool, radius: number, t: number, lag = 0): string[] {
  // Nace redonda, como una gota, y se va encrespando
  const rough = Math.min(1, radius / 260);
  return Array.from({ length: POINTS }, (_, i) => {
    const a = (i / POINTS) * Math.PI * 2, swell = Math.sin(a * 11 + t * 5 + lag) * 0.026 + Math.sin(a * 18 - t * 7 + lag * 2) * 0.014 + Math.sin(a * 5 + t * 3) * 0.022;
    const r = Math.max(0, radius) * (1 + swell * rough);
    return `${(x + Math.cos(a) * r).toFixed(1)}px ${(y + Math.sin(a) * r).toFixed(1)}px`;
  });
}

/** Los recortes de cada momento: la página nueva, por dentro de la ola; la de antes, por fuera. */
export function frames(pool: Pool) {
  // Las ondas restan hasta un 7 %: con margen, el último cuadro siempre cubre todo
  const full = reach(pool) * 1.1, { width: w, height: h } = pool;
  const steps = Array.from({ length: FRAMES + 1 }, (_, i) => { const t = i / FRAMES; return { t, front: (0.5 - Math.cos(Math.PI * t) / 2) * full * (1 + CREST) }; });
  return {
    next: steps.map(({ t, front }) => `polygon(${edge(pool, front - full * CREST * Math.min(1, t * 4), t, 1.6).join()})`),
    crest: { width: full * CREST, at: steps.map(({ front }) => `${front.toFixed(1)}px`) },
    before: steps.map(({ t, front }) => { const hole = edge(pool, front, t); return `polygon(evenodd,0px 0px,${w}px 0px,${w}px ${h}px,0px ${h}px,0px 0px,${[...hole, hole[0]].join()})`; }),
  };
}

/** Aplica el cambio bajo la ola. Sin soporte del navegador, o si se pidió menos movimiento, cambia sin más. */
export async function wave(from: Element, apply: () => void) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply();
  const root = document.documentElement, box = from.getBoundingClientRect(), pool = { x: box.left + box.width / 2, y: box.top + box.height / 2, width: window.innerWidth, height: window.innerHeight };
  // Calculado antes de empezar: la primera ola no debe tropezar
  const { next, before, crest } = frames(pool);
  root.dataset.ola = '';
  root.style.setProperty('--ola-x', `${pool.x}px`); root.style.setProperty('--ola-y', `${pool.y}px`);
  // La espera le da tiempo a React de pintar lo elegido antes de la segunda foto
  const change = document.startViewTransition(() => { apply(); return new Promise<void>((done) => { setTimeout(done, 40); }); });
  current = change;
  try {
    await change.ready;
    const timing = { duration: DURATION, fill: 'both' } as const;
    root.style.setProperty('--ola-w', `${crest.width}px`);
    root.animate({ '--ola-r': crest.at }, { ...timing, pseudoElement: '::view-transition-group(root)' });
    root.animate({ clipPath: next }, { ...timing, pseudoElement: '::view-transition-new(root)' });
    root.animate({ clipPath: before }, { ...timing, pseudoElement: '::view-transition-old(root)' });
    await change.finished;
  } catch { /* Otra elección la interrumpió, o la pestaña no estaba a la vista: el cambio ya quedó */ }
  if (current === change) { delete root.dataset.ola; for (const name of ['--ola-x', '--ola-y', '--ola-w']) root.style.removeProperty(name); }
}
let current: ViewTransition | undefined;
