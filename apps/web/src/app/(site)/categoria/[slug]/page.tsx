import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Catalog, type Search } from '@/components/site/catalog';
import { plain, sentenceCase } from '@/lib/copy';
import { findCategory, getCategories } from '@/lib/public-api';

type Props = { params: Promise<{ slug: string }>; searchParams: Search };
const load = async (params: Props['params']) => findCategory(await getCategories(), (await params).slug);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const category = (await load(params))?.at(-1);
  if (!category) return {};
  return { title: sentenceCase(category.name), description: category.description ? plain(category.description).slice(0, 160) : undefined, alternates: { canonical: `/categoria/${category.slug}` } };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const path = await load(params);
  const category = path?.at(-1);
  if (!path || !category) notFound();
  const trail = [{ href: '/catalogo', label: 'Catálogo' }, ...path.slice(0, -1).map((c) => ({ href: `/categoria/${c.slug}`, label: sentenceCase(c.name) }))];
  return <Catalog search={searchParams} title={sentenceCase(category.name)} description={category.description} trail={trail} category={category.slug} sections={category.children} base={`/categoria/${category.slug}`} />;
}
