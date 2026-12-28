import type { CategoryNode } from '@athenea/contracts';
import { SITE_URL } from './env';
import { getCategories, getCourses, getSlugs } from './public-api';
import { courseHome, joining, lessonPath, optional } from './training';

/** Igual que en la API: cuántas fichas van en cada tanda. Google no acepta más de 50.000 direcciones en un archivo. */
const PER_PART = 10_000;
export const GENERAL = 'general.xml';
const xml = (root: string, item: string, paths: string[]) => new Response(
  `<?xml version="1.0" encoding="UTF-8"?>\n<${root} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((path) => `<${item}><loc>${SITE_URL}${path}</loc></${item}>`).join('\n')}\n</${root}>`,
  { headers: { 'content-type': 'application/xml' } },
);
const total = (tree: CategoryNode[]) => tree.reduce((sum, c) => sum + c.productCount, 0);

/** El índice: un archivo con las páginas generales y uno por cada tanda de fichas. */
export async function sitemapIndex() {
  const parts = Math.ceil(total(await getCategories()) / PER_PART);
  return xml('sitemapindex', 'sitemap', [GENERAL, ...Array.from({ length: parts }, (_, i) => `productos-${i}.xml`)].map((name) => `/sitemap/${name}`));
}

export async function sitemapPart(name: string) {
  if (name === GENERAL) {
    const [categories, courses] = await Promise.all([getCategories(), getCourses()]);
    const flat = (nodes: CategoryNode[]): CategoryNode[] => nodes.flatMap((n) => [n, ...flat(n.children)]);
    return xml('urlset', 'url', [
      '', '/catalogo', ...(optional(courses).length ? ['/capacitaciones'] : []), ...(joining(courses) ? ['/unirme'] : []), '/referidos',
      ...flat(categories).filter((c) => c.productCount > 0).map((c) => `/categoria/${c.slug}`),
      // Con capacitación inicial, las demás se abren al registrarse: no van a Google
      ...(joining(courses) ? courses.filter((c) => c.initial) : courses).flatMap((c) => [...(c.initial ? [] : [courseHome(c)]), ...c.lessons.map((l) => lessonPath(c, l))]),
    ]);
  }
  const part = /^productos-(\d{1,2})\.xml$/.exec(name)?.[1];
  const slugs = part ? await getSlugs(Number(part)) : [];
  return slugs.length ? xml('urlset', 'url', slugs.map((slug) => `/producto/${slug}`)) : new Response(null, { status: 404 });
}
