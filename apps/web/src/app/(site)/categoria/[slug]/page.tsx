import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Catalog, type Search } from '@/components/site/catalog';
import { plain, sentenceCase } from '@/lib/copy';
import { plural } from '@/lib/format';
import { findCategory, getCategories } from '@/lib/public-api';

type Props = { params: Promise<{ slug: string }>; searchParams: Search };
const load = async (params: Props['params']) => findCategory(await getCategories(), (await params).slug);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const category = (await load(params))?.at(-1);
  if (!category) return {};
  const name = sentenceCase(category.name);
  return {
    title: name, alternates: { canonical: `/categoria/${category.slug}` },
    description: category.description ? plain(category.description).slice(0, 160) : `${name} para vender con ATHENEA+: precios y plazos de ${plural(category.productCount, 'producto', 'productos')}.`,
    // La imagen que el dueño puso en la categoría es la que se ve al compartir el enlace
    ...(category.imageUrl ? { openGraph: { images: [category.imageUrl] } } : {}),
  };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const path = await load(params);
  if (!path) notFound();
  return <Catalog search={searchParams} path={path} />;
}
