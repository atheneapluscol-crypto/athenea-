/**
 * Lo que se abre encima de la página sin apagarla: el menú y por dónde escribirnos. Una ventana modal obliga al navegador a
 * repasar la página entera al abrir y al cerrar, un cuarto de segundo en un celular modesto; esto, la décima parte. Escape,
 * el botón de atrás y tocar por fuera la cierran solos. Donde el navegador no sabe hacerlo (iPhone con iOS 16), queda modal.
 */
const light = () => 'showPopover' in HTMLElement.prototype;
export const isShown = (box: HTMLDialogElement) => (light() ? box.matches(':popover-open') : box.open);
export function show(box: HTMLDialogElement) { if (isShown(box)) return; if (light()) box.showPopover(); else box.showModal(); }
export function hide(box: HTMLDialogElement) { if (!isShown(box)) return; if (light()) box.hidePopover(); else box.close(); }
/** Quien sigue de largo con el teclado ya salió de ahí. */
export const leaving = (e: { currentTarget: HTMLDialogElement; relatedTarget: EventTarget | null }) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) hide(e.currentTarget); };

/** Tocar por fuera solo cierra: lo que hubiera debajo del dedo no se abre. Devuelve cómo dejar de escuchar. */
export function onlyCloses(box: HTMLDialogElement): () => void {
  let outside = false;
  const press = (e: Event) => { outside = isShown(box) && !box.contains(e.target as Node); };
  const release = () => { if (outside) hide(box); };
  // `detail` es 0 cuando el clic viene del teclado: ese no nació de tocar por fuera
  const click = (e: MouseEvent) => { if (outside && e.detail) { e.preventDefault(); e.stopPropagation(); } outside = false; };
  addEventListener('pointerdown', press, true); addEventListener('pointerup', release, true); addEventListener('click', click, true);
  return () => { removeEventListener('pointerdown', press, true); removeEventListener('pointerup', release, true); removeEventListener('click', click, true); };
}
