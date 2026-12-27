import type { ProductDetail } from '@athenea/contracts';
import { IconChevronRight } from '@tabler/icons-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Ask } from '@/components/site/ask';
import { Card, SHELF } from '@/components/site/card';
import { Gallery } from '@/components/site/gallery';
import { H2, Wrap } from '@/components/site/parts';
import { Prose } from '@/components/site/prose';
import { Share } from '@/components/site/share';
import { plain, sentenceCase, whatsappLink } from '@/lib/copy';
import { SITE_URL } from '@/lib/env';
import { priceRange } from '@/lib/format';
import { optionsLine, productName } from '@/lib/product';
import { getProduct, getProducts, getSite } from '@/lib/public-api';

export const revalidate = 30;
/** Ninguno al compilar: cada ficha se genera en su primera visita y desde ahí se sirve ya hecha. */
export const generateStaticParams = () => [];
type Props = { params: Promise<{ slug: string }> };

/** Lo primero que se lee en Google y al compartir: precio y plazos. */
function summary(product: ProductDetail): string {
  const cost = product.minPrice === null ? 'Consulta el precio por WhatsApp' : priceRange(product.minPrice, product.maxPrice);
  return [cost, optionsLine(product.options), product.description && plain(product.description).replace(/\s+/g, ' ')].filter(Boolean).join('. ').slice(0, 160);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  if (!product) return {};
  return {
    title: productName(product.name).full, description: summary(product), alternates: { canonical: `/producto/${product.slug}` },
    ...(product.imageUrl ? { openGraph: { images: [product.imageUrl] } } : {}),
  };
}

/** Datos para que los buscadores muestren el precio. */
function structured(product: ProductDetail, name: string) {
  const prices = product.variants.flatMap((v) => v.price ?? []);
  return JSON.stringify({
    '@context': 'https://schema.org', '@type': 'Product', name, image: product.imageUrls, category: sentenceCase(product.category.name),
    ...(prices.length ? { offers: { '@type': 'AggregateOffer', priceCurrency: 'COP', lowPrice: Math.min(...prices), highPrice: Math.max(...prices), offerCount: prices.length, availability: `https://schema.org/${product.available ? 'InStock' : 'OutOfStock'}`, url: `${SITE_URL}/producto/${product.slug}` } } : {}),
  }).replace(/</g, '\\u003c');
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const [product, { contact }] = await Promise.all([getProduct(slug), getSite()]);
  if (!product) notFound();
  const { title, detail, full } = productName(product.name), category = sentenceCase(product.category.name);
  const related = (await getProducts(new URLSearchParams({ category: product.category.slug, pageSize: '5', page: '1', sort: 'default' })))?.items.filter((p) => p.id !== product.id).slice(0, 4) ?? [];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structured(product, full) }} />
      <div className="tile-night overflow-clip bg-night text-white">
        <Wrap className="pt-5 pb-8 md:pt-8 md:pb-16">
          <div className="relative z-1 mb-5 flex items-center justify-between gap-4 md:mb-7"><nav aria-label="Ruta"><ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-mist">
            <li className="flex items-center gap-1.5"><Link href="/catalogo" className="hover:text-white hover:underline">Catálogo</Link><IconChevronRight size={14} aria-hidden /></li>
            <li><Link href={`/categoria/${product.category.slug}`} className="hover:text-white hover:underline">{category}</Link></li>
          </ol></nav><Share title={full} /></div>
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-14 gap-y-7 lg:grid-cols-[1.08fr_1fr] xl:gap-x-18">
            <Gallery images={product.imageUrls} name={full} category={product.category.name} />
            <div className="relative">
              <h1 className={`font-display leading-[1.06] font-medium tracking-[-0.03em] text-balance text-white [overflow-wrap:anywhere] ${title.length > 48 ? 'text-[clamp(1.5rem,1.2rem+1.1vw,2.125rem)]' : 'text-[clamp(2rem,1.5rem+2vw,3.25rem)]'}`}>
                {title}{detail ? <span className="mt-2 block font-sans text-lg leading-snug font-normal tracking-normal text-mist md:text-xl">{detail}</span> : null}
              </h1>
              <div className="mt-6 rounded-3xl bg-white p-5 text-text sm:p-7 md:mt-8"><Ask variants={product.variants} optionName={product.optionName} fallback={whatsappLink(contact.whatsapp, `Hola ATHENEA+, me interesa ${product.name}.`)} /></div>
            </div>
          </div>
        </Wrap>
      </div>

      {product.description ? (
        <section className="py-14 md:py-20" aria-labelledby="detalles">
          <Wrap className="grid gap-x-20 gap-y-8 lg:grid-cols-[1fr_1.9fr]">
            <H2 id="detalles" className="self-start lg:sticky lg:top-24">Detalles</H2>
            <Prose text={product.description} fold className="faq" />
          </Wrap>
        </section>
      ) : null}

      {related.length ? (
        <section className={product.description ? 'bg-ice py-14 md:py-20' : 'py-14 md:py-20'} aria-labelledby="parecidos">
          <Wrap>
            <div className="mb-7 flex flex-wrap items-end justify-between gap-x-8 gap-y-2 md:mb-10">
              <H2 id="parecidos">Más en {category}</H2>
              <Link href={`/categoria/${product.category.slug}`} className="font-medium text-brand underline-offset-4 hover:underline">Ver todo</Link>
            </div>
            <ul className={`${SHELF} grid-cols-2 lg:grid-cols-4`}>{related.map((p) => <Card key={p.id} product={p} />)}</ul>
          </Wrap>
        </section>
      ) : null}
    </>
  );
}
