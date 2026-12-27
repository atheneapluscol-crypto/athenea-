import { IconChevronRight } from '@tabler/icons-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Ask } from '@/components/site/ask';
import { Gallery } from '@/components/site/gallery';
import { OwnerText, Wrap } from '@/components/site/parts';
import { plain, sentenceCase, whatsappLink } from '@/lib/copy';
import { getProduct, getSite } from '@/lib/public-api';

export const revalidate = 30;
/** Ninguno al compilar: cada ficha se genera en su primera visita y desde ahí se sirve ya hecha. */
export const generateStaticParams = () => [];
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  if (!product) return {};
  return {
    title: product.name, alternates: { canonical: `/producto/${product.slug}` },
    description: product.description ? plain(product.description).slice(0, 160) : `${product.name} en el catálogo de ATHENEA+.`,
    ...(product.imageUrl ? { openGraph: { images: [product.imageUrl] } } : {}),
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const [product, { contact }] = await Promise.all([getProduct(slug), getSite()]);
  if (!product) notFound();
  return (
    <Wrap className="py-8 md:py-12">
      <nav aria-label="Ruta" className="mb-6"><ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted">
        <li className="flex items-center gap-1.5"><Link href="/catalogo" className="hover:text-ink hover:underline">Catálogo</Link><IconChevronRight size={14} aria-hidden /></li>
        <li><Link href={`/categoria/${product.category.slug}`} className="hover:text-ink hover:underline">{sentenceCase(product.category.name)}</Link></li>
      </ol></nav>
      <div className="grid items-start gap-x-16 gap-y-10 lg:grid-cols-2">
        <Gallery images={product.imageUrls} name={product.name} />
        <div className="lg:sticky lg:top-24">
          <h1 className="mb-6 font-display text-[clamp(1.625rem,1.2rem+1.6vw,2.5rem)] leading-[1.12] font-medium tracking-[-0.025em] text-balance [overflow-wrap:anywhere]">{product.name}</h1>
          <Ask variants={product.variants} optionName={product.optionName} fallback={whatsappLink(contact.whatsapp, `Hola ATHENEA+, me interesa ${product.name}.`)} />
          {product.description ? <OwnerText text={product.description} className="mt-10 border-t border-line pt-8" /> : null}
        </div>
      </div>
    </Wrap>
  );
}
