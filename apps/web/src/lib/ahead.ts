import { ownImage } from '@athenea/contracts/images';

/** La foto con la que cada producto ya se vio en una lista. Su ficha empieza con ella, y no con un hueco. */
const seen = new Map<string, string>();
export const seenPhoto = (url: string | undefined) => { const own = url && ownImage(url); return own ? seen.get(own.share) : undefined; };

/** Lo que se adelanta: las listas, las fichas y las capacitaciones. Lo demás ya lo adelanta Next entero. */
export const PAGES = ['/catalogo', '/categoria/', '/producto/', '/capacitaciones/'].map((path) => `a[href^="${path}"]`).join();

/** La página a la que alguien está por entrar y, si es una ficha, el juego de tamaños de su foto grande. */
export function upcoming(target: EventTarget | null): { href: string; photo?: { src: string; srcSet: string } } | null {
  const link = target instanceof Element ? target.closest<HTMLAnchorElement>(PAGES) : null, href = link?.getAttribute('href');
  if (!link || !href) return null;
  const img = href.startsWith('/producto/') && link.querySelector('img'), own = img && ownImage(img.src);
  if (!own) return { href };
  if (img.complete && img.naturalWidth) seen.set(own.share, img.currentSrc);
  return { href, photo: { src: own.at(640, 'avif'), srcSet: own.widths.map((w) => `${own.at(w, 'avif')} ${w}w`).join(', ') } };
}
