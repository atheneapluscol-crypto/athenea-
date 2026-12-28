/** Los órdenes del catálogo: cómo se leen en el menú y cómo van en la dirección. Sin zod: lo usa el navegador. */
export const SORTS = {
  default: { label: 'Recomendados', slug: 'recomendados' }, price_asc: { label: 'Menor precio', slug: 'menor-precio' }, price_desc: { label: 'Mayor precio', slug: 'mayor-precio' },
  newest: { label: 'Más nuevos', slug: 'nuevos' }, name: { label: 'Nombre, A a Z', slug: 'nombre' },
} as const;
