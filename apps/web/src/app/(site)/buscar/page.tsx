import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Catalog } from '@/components/site/catalog';
import { pathTo } from '@/lib/listing';
import { listingUrl, pageFrom, sortFrom } from '@/lib/listing-url';

export const metadata: Metadata = { title: 'Buscar en el catálogo', robots: { index: false } };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
/** Lo único del catálogo que se arma en cada visita. `en`: la categoría donde se busca. */
export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams, category = one(raw.en), q = one(raw.q).trim().slice(0, 80);
  const sort = sortFrom(one(raw.orden));
  if (!q) redirect(listingUrl({ category, sort }));
  return <Catalog path={await pathTo(category)} q={q} sort={sort} page={pageFrom(one(raw.pagina)) ?? 1} />;
}
