import type { Spot } from '@athenea/contracts';

/**
 * Dónde señala alguien, dicho de forma que valga en otro monitor: "a media altura del campo Precio", no "a 412 píxeles".
 * Una pieza se reconoce por lo que dice, que es igual para todos: su nombre (`data-at`), a dónde lleva o su etiqueta.
 */
const quote = (text: string) => `"${text.replace(/["\\]/g, '\\$&')}"`;
const FIND: Record<string, (value: string) => string> = {
  '@': (v) => `[data-at=${quote(v)}]`,
  a: (v) => `a[href=${quote(v)}], a[href^=${quote(`${v}?`)}]`,
  l: (v) => `[aria-label=${quote(v)}], [aria-label^=${quote(`${v}: `)}]`,
};
const nameOf = (el: Element): string | undefined => {
  const at = el.getAttribute('data-at'), href = el.getAttribute('href'), label = el.getAttribute('aria-label');
  // "Categoría: Streaming" dice también lo elegido, que puede no ser lo mismo en los dos lados
  return at ? `@${at}` : href?.startsWith('/panel') ? `a${href.split('?')[0]}` : label ? `l${label.split(': ')[0]}` : undefined;
};
export const root = () => document.getElementById('contenido');
export function find(name: string): Element | null {
  const main = root();
  if (!name || !main) return main;
  try { return main.querySelector(FIND[name[0]!]?.(name.slice(1)) ?? ':not(*)'); } catch { return null; }
}
/** La pieza más pequeña que contiene a `el` y que en otra pantalla se puede volver a encontrar. */
export function pieceOf(el: Element | null): { name: string; el: Element } | null {
  const main = root();
  if (!el || !main?.contains(el)) return null;
  for (let at: Element | null = el; at && at !== main; at = at.parentElement) { const name = nameOf(at); if (name && name.length <= 200 && find(name) === at) return { name, el: at }; }
  return { name: '', el: main };
}
const near = (n: number, most: number) => Math.round(Math.min(most, Math.max(-1, n)) * 1e4) / 1e4;
export function spotAt(el: Element | null, x: number, y: number): Spot | null {
  const piece = pieceOf(el);
  if (!piece) return null;
  const box = piece.el.getBoundingClientRect();
  return { at: piece.name, x: near((x - box.left) / (box.width || 1), 2), y: near((y - box.top) / (piece.name ? box.height || 1 : 1_000), piece.name ? 2 : 200) };
}
export function pointOf({ at, x, y }: Spot, el: Element): { x: number; y: number } {
  const box = el.getBoundingClientRect();
  return { x: box.left + x * box.width, y: box.top + y * (at ? box.height : 1_000) };
}
