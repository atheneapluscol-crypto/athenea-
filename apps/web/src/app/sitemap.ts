import type { CategoryNode, ProductCard } from '@athenea/contracts';
import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/env';
import { getCategories, getCourses, getProducts } from '@/lib/public-api';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categories, courses] = await Promise.all([getCategories(), getCourses()]);
  const flat = (nodes: CategoryNode[]): CategoryNode[] => nodes.flatMap((n) => [n, ...flat(n.children)]);
  const products: ProductCard[] = [];
  for (let page = 1; ; page++) {
    const result = await getProducts(new URLSearchParams({ pageSize: '100', page: String(page), sort: 'default' }));
    products.push(...(result?.items ?? []));
    if (!result?.items.length || products.length >= result.total) break;
  }
  return [
    '', '/catalogo', ...(courses.length ? ['/capacitaciones'] : []),
    ...flat(categories).filter((c) => c.productCount > 0).map((c) => `/categoria/${c.slug}`),
    ...courses.map((c) => `/capacitaciones/${c.slug}`), ...products.map((p) => `/producto/${p.slug}`),
  ].map((path) => ({ url: SITE_URL + path }));
}
