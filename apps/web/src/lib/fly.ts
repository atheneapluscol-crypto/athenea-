/** Lo que pasa de un lugar a otro llega volando desde donde estaba, en vez de aparecer. Ya está puesto en su sitio: esto solo dice de dónde viene. */
export function fly(el: HTMLElement, from?: DOMRect) {
  const to = el.getBoundingClientRect();
  if (!from?.width || !to.width || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const x = from.left + from.width / 2 - to.left - to.width / 2, y = from.top + from.height / 2 - to.top - to.height / 2;
  el.animate([{ transform: `translate(${x}px, ${y}px) scale(${from.width / to.width})` }, { transform: `translate(${x * 0.35}px, ${y * 0.22 - 24}px) scale(1.06)`, offset: 0.55 }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)' });
}
