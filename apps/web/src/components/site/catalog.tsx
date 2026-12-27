import type { CategoryNode, ProductCard } from '@athenea/contracts';
import { ProductSort } from '@athenea/contracts';
import { IconArrowLeft, IconArrowRight, IconSearch } from '@tabler/icons-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { sentenceCase, whatsappLink } from '@/lib/copy';
import { plural, priceRange } from '@/lib/format';
import { getProducts, getSite } from '@/lib/public-api';
import { NoPhoto, PageHead, Photo, siteButton, Wrap } from './parts';
import { SortSelect } from './sort-select';

export type Search = Promise<Record<string, string | string[] | undefined>>;
const PAGE_SIZE = 24;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export function Card({ product, eager }: { product: ProductCard; eager?: boolean }) {
  return (
    <li>
      <Link href={`/producto/${product.slug}`} className="group block">
        <span className="relative block aspect-square overflow-hidden rounded-2xl bg-ice">
          {product.imageUrl ? <Photo src={product.imageUrl} alt="" eager={eager} sizes="(min-width: 1024px) 18rem, (min-width: 640px) 33vw, 50vw" className="transition-transform duration-500 ease-out group-hover:scale-[1.03]" /> : <NoPhoto />}
        </span>
        <span className="mt-3 line-clamp-2 text-[0.9375rem] leading-snug font-medium text-ink [overflow-wrap:anywhere] group-hover:text-brand">{product.name}</span>
        <span className="tnum mt-1 block text-[0.9375rem] text-muted">{priceRange(product.minPrice, product.maxPrice)}</span>
      </Link>
    </li>
  );
}

export async function Catalog({ search, title, description, trail, category, sections, base }: {
  search: Search; title: string; description?: string | null; trail: { href: string; label: string }[]; category?: string; sections: CategoryNode[]; base: string;
}) {
  const raw = await search;
  const q = one(raw.q).trim().slice(0, 80);
  const sort = ProductSort.safeParse(one(raw.sort)).data ?? 'default';
  const page = Math.min(10_000, Math.max(1, Math.trunc(Number(one(raw.page))) || 1));
  const params = new URLSearchParams({ pageSize: String(PAGE_SIZE), page: String(page), sort, ...(category ? { category } : {}), ...(q ? { q } : {}) });
  const [result, { contact }] = await Promise.all([getProducts(params), getSite()]);
  const pages = result ? Math.max(1, Math.ceil(result.total / PAGE_SIZE)) : 0;
  if (!result || page > pages) notFound();

  const link = (changes: { page?: number }) => {
    const next = new URLSearchParams({ ...(q ? { q } : {}), ...(sort !== 'default' ? { sort } : {}), ...(changes.page && changes.page > 1 ? { page: String(changes.page) } : {}) });
    return next.size ? `${base}?${next}` : base;
  };
  const inside = sections.filter((c) => c.productCount > 0);

  return (
    <>
      <PageHead title={title} description={description} trail={trail}>
        {inside.length ? (
          <ul className="-mx-5 mt-8 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0">
            {inside.map((c) => <li key={c.id} className="shrink-0"><Link href={`/categoria/${c.slug}`} className="inline-flex h-11 items-center gap-2 rounded-full border border-white/25 px-4 text-[0.9375rem] transition-colors duration-200 hover:border-white/60 hover:bg-white/8">{sentenceCase(c.name)}<span className="tnum text-mist">{c.productCount}</span></Link></li>)}
          </ul>
        ) : null}
      </PageHead>
      <Wrap className="py-10 md:py-14">
        <div className="mb-8 flex flex-wrap items-center gap-x-6 gap-y-4">
          <form action={base} role="search" className="relative w-full sm:w-80">
            <IconSearch size={20} aria-hidden className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
            <input key={q} type="search" name="q" defaultValue={q} maxLength={80} aria-label={category ? `Buscar en ${title}` : 'Buscar en el catálogo'} placeholder={category ? 'Buscar aquí' : 'Buscar en el catálogo'} className="h-12 w-full rounded-full border border-line-strong bg-white pr-5 pl-12 text-base text-ink transition-colors duration-200 hover:border-ink/40 focus-visible:border-brand" />
            {sort !== 'default' ? <input type="hidden" name="sort" value={sort} /> : null}
          </form>
          <p className="tnum text-muted">{plural(result.total, 'producto', 'productos')}{q ? <> para “{q}”. <Link href={base} className="text-brand underline underline-offset-3">Quitar búsqueda</Link></> : null}</p>
          {result.total > 1 ? <SortSelect value={sort} base={base} q={q} /> : null}
        </div>

        {result.items.length ? (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:gap-x-6 md:gap-y-10 lg:grid-cols-4">{result.items.map((p, i) => <Card key={p.id} product={p} eager={i < 4} />)}</ul>
        ) : (
          <div className="py-16 text-center">
            <p className="font-display text-2xl font-medium tracking-[-0.02em] text-ink">{q ? 'No encontramos ese producto' : 'Aún no hay productos aquí'}</p>
            <p className="mx-auto mt-2 max-w-[44ch] text-muted">Pregúntanos por WhatsApp: puede que lo tengamos y todavía no esté publicado.</p>
            <a href={whatsappLink(contact.whatsapp, q ? `Hola ATHENEA+, busco "${q}" y no lo vi en la página.` : undefined)} target="_blank" rel="noopener" className={siteButton('ink', 'mt-7')}>Preguntar por WhatsApp</a>
          </div>
        )}

        {pages > 1 ? (
          <nav aria-label="Páginas" className="mt-14 flex items-center justify-between gap-4 border-t border-line pt-6">
            {page > 1 ? <Link href={link({ page: page - 1 })} rel="prev" className={siteButton('outline', 'max-sm:px-4')}><IconArrowLeft size={18} aria-hidden />Anterior</Link> : <span className="w-28" />}
            <p className="tnum text-muted">Página {page} de {pages}</p>
            {page < pages ? <Link href={link({ page: page + 1 })} rel="next" className={siteButton('outline', 'max-sm:px-4')}>Siguiente<IconArrowRight size={18} aria-hidden /></Link> : <span className="w-28" />}
          </nav>
        ) : null}
      </Wrap>
    </>
  );
}
