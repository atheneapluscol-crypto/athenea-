import { SORTS } from '@athenea/contracts/orden';

export { SORTS };
export type Sort = keyof typeof SORTS;
export const sortFrom = (slug: string) => (Object.keys(SORTS) as Sort[]).find((s) => SORTS[s].slug === slug);

export interface Listing { category?: string; q?: string; sort?: Sort; page?: number }
/**
 * Cada orden y cada página tienen su propia dirección, sin `?`: así se guardan ya hechas y se abren al instante.
 * /catalogo, /catalogo/menor-precio/2, /categoria/juegos/nuevos/1. Solo una búsqueda lleva `?`.
 */
export function listingUrl({ category, q, sort = 'default', page = 1 }: Listing): string {
  if (q) return `/buscar?${new URLSearchParams({ q, ...(category ? { en: category } : {}), ...(sort !== 'default' ? { orden: SORTS[sort].slug } : {}), ...(page > 1 ? { pagina: String(page) } : {}) })}`;
  const base = category ? `/categoria/${category}` : '/catalogo';
  return sort === 'default' && page === 1 ? base : `${base}/${SORTS[sort].slug}/${page}`;
}

/** Un número de página bien escrito; si no, null. Hasta 9.999: 50.000 productos son más de 2.000 páginas. */
export const pageFrom = (text: string) => (/^[1-9]\d{0,3}$/.test(text) ? Number(text) : null);
/** Las tres de en medio, sin la primera ni la última: donde se está y las de al lado. En las puntas son las tres que siguen, para que la fila no cambie de ancho. */
export function pagesNear(page: number, pages: number): number[] {
  const start = Math.max(2, Math.min(page - 1, pages - 3));
  return [start, start + 1, start + 2].filter((n) => n < pages);
}
