import type { Metadata } from 'next';
import { Catalog, type Search } from '@/components/site/catalog';

export const metadata: Metadata = { title: 'Catálogo', alternates: { canonical: '/catalogo' }, description: 'Todos los productos y servicios que puedes vender con ATHENEA+.' };

export default function CatalogPage({ searchParams }: { searchParams: Search }) {
  return <Catalog search={searchParams} />;
}
