import type { CategoryNode } from '@athenea/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { plain, sentenceCase } from './copy';
import { plural } from './format';
import { pageFrom, sortFrom } from './listing-url';
import { shared } from './picture';
import { findCategory, getCategories } from './public-api';

/** El camino hasta la categoría; sin categoría es todo el catálogo. */
export async function pathTo(slug?: string): Promise<CategoryNode[]> {
  return slug ? findCategory(await getCategories(), slug) ?? notFound() : [];
}

/** Orden y página de una dirección. Lo que no existe es 404: no se inventan páginas. */
export function placeFrom({ orden, pagina }: { orden: string; pagina: string }) {
  const sort = sortFrom(orden), page = pageFrom(pagina);
  return sort && page ? { sort, page } : notFound();
}

export async function listingMetadata(slug?: string): Promise<Metadata> {
  if (!slug) return { title: 'Catálogo', alternates: { canonical: '/catalogo' }, description: 'Todos los productos y servicios que puedes vender con ATHENEA+.' };
  const category = findCategory(await getCategories(), slug)?.at(-1);
  if (!category) return {};
  const name = sentenceCase(category.name);
  return {
    title: name, alternates: { canonical: `/categoria/${category.slug}` },
    description: category.description ? plain(category.description).slice(0, 160) : category.productCount ? `${name} para vender con ATHENEA+: precios y plazos de ${plural(category.productCount, 'producto', 'productos')}.` : `${name} para vender con ATHENEA+. Estamos subiendo los productos.`,
    // La imagen que el dueño puso en la categoría es la que se ve al compartir el enlace
    ...shared(category.imageUrl),
  };
}
