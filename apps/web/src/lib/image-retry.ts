/** Esperas antes de volver a pedir una foto que no llegó. */
export const WAITS = [800, 3_000, 10_000];

export type Shot = Pick<HTMLImageElement, 'src' | 'isConnected' | 'style'>;

/** Una foto que no llega casi siempre es un corte de un segundo: se vuelve a pedir. Si no hay caso, queda su espacio limpio, sin el icono de imagen rota. */
export function imageRetry(later: (run: () => void, ms: number) => unknown = setTimeout) {
  let tries = new WeakMap<Shot, number>();
  const hidden = new WeakSet<Shot>();
  const failed = (img: Shot) => {
    const n = tries.get(img) ?? 0;
    if (n >= WAITS.length) { img.style.visibility = 'hidden'; hidden.add(img); return; }
    tries.set(img, n + 1);
    // Asignar la misma dirección hace que el navegador la pida otra vez
    // oxlint-disable-next-line no-self-assign -- ponerle la misma dirección la vuelve a pedir
    later(() => { if (img.isConnected) img.src = img.src; }, WAITS[n]!);
  };
  return { failed, arrived: (img: Shot) => { tries.delete(img); if (hidden.delete(img)) img.style.visibility = ''; }, forget: () => { tries = new WeakMap(); } };
}
