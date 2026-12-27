import type { CategoryNode, ProductCard } from '@athenea/contracts';
import { ProductSort } from '@athenea/contracts';
import { IconArrowLeft, IconArrowRight, IconSearch, IconX } from '@tabler/icons-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { sentenceCase, whatsappLink } from '@/lib/copy';
import { plural, priceRange } from '@/lib/format';
import { optionsLine, productName } from '@/lib/product';
import { getCategories, getProducts, getSite, sellable } from '@/lib/public-api';
import { Glyph } from './glyphs';
import { NoPhoto, PageHead, Photo, siteButton, Wrap } from './parts';
import { SortSelect } from './sort-select';

export type Search = Promise<Record<string, string | string[] | undefined>>;
const PAGE_SIZE = 24;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
const filled = (nodes: CategoryNode[]) => nodes.filter((c) => c.productCount > 0);

export function Card({ product, eager }: { product: ProductCard; eager?: boolean }) {
  const { title, detail } = productName(product.name);
  const options = optionsLine(product.options);
  return (
    <li className="flex">
      <Link href={`/producto/${product.slug}`} className="card group flex w-full flex-col overflow-hidden rounded-2xl border border-line bg-white">
        <span className="relative block aspect-square overflow-hidden bg-night">
          {product.imageUrl ? <Photo src={product.imageUrl} alt="" eager={eager} sizes="(min-width: 1024px) 18rem, (min-width: 640px) 33vw, 50vw" className="transition-transform duration-500 ease-out group-hover:scale-[1.03]" /> : <NoPhoto category={product.category.name} />}
        </span>
        <span className="flex flex-1 flex-col p-3.5 sm:p-4">
          <span className="line-clamp-2 leading-snug font-medium text-ink [overflow-wrap:anywhere] group-hover:text-brand">{title}</span>
          {detail ? <span className="mt-0.5 line-clamp-2 text-sm leading-snug text-muted sm:line-clamp-1">{detail}</span> : null}
          <span className="mt-auto block pt-3">
            {!product.available ? <span className="block font-medium text-muted">Agotado por ahora</span>
              : product.minPrice === null ? <span className="block font-medium text-muted">Consultar precio</span>
              : <span className="tnum block text-[1.0625rem] leading-snug font-semibold tracking-[-0.01em] text-ink">{priceRange(product.minPrice, product.maxPrice)}</span>}
            {options ? <span className="tnum mt-1 line-clamp-2 text-sm leading-snug text-muted">{options}</span> : null}
          </span>
        </span>
      </Link>
    </li>
  );
}

const ROW = 'flex min-h-10 items-center justify-between gap-3 rounded-lg px-3 py-1.5 leading-snug transition-colors duration-150 hover:bg-ice aria-[current=page]:bg-brand-wash aria-[current=page]:font-medium aria-[current=page]:text-ink';

/** Filtro por categoría en computador: el árbol, abierto solo por donde se está. */
function Tree({ nodes, path, depth = 0 }: { nodes: CategoryNode[]; path: CategoryNode[]; depth?: number }) {
  return (
    <ul className={depth ? 'my-1 ml-3 border-l border-line pl-2' : 'mt-0.5'}>
      {filled(nodes).map((c) => (
        <li key={c.id}>
          <Link href={`/categoria/${c.slug}`} aria-current={path.at(-1)?.id === c.id ? 'page' : undefined} className={`${ROW} ${depth ? 'text-[0.9375rem]' : ''}`}>
            {sentenceCase(c.name)}<span className="tnum text-sm text-muted">{c.productCount}</span>
          </Link>
          {path[depth]?.id === c.id && filled(c.children).length ? <Tree nodes={c.children} path={path} depth={depth + 1} /> : null}
        </li>
      ))}
    </ul>
  );
}

/** El mismo filtro en celular: una fila que se desliza, con lo elegido de primero para que siempre se vea. */
function Chips({ nodes, active, first, label }: { nodes: CategoryNode[]; active?: CategoryNode; first: { href: string; label: string; current: boolean }; label: string }) {
  const chip = 'inline-flex h-11 items-center rounded-full border border-line-strong px-4 whitespace-nowrap aria-[current]:border-ink aria-[current]:bg-ink aria-[current]:text-white';
  const ordered = filled(nodes).toSorted((a, b) => Number(b.id === active?.id) - Number(a.id === active?.id));
  return (
    <ul aria-label={label} className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
      <li><Link href={first.href} aria-current={first.current ? 'true' : undefined} className={chip}>{first.label}</Link></li>
      {ordered.map((c) => <li key={c.id}><Link href={`/categoria/${c.slug}`} aria-current={c.id === active?.id ? 'true' : undefined} className={chip}>{sentenceCase(c.name)}</Link></li>)}
    </ul>
  );
}

/** Catálogo completo, o una categoría si llega su ruta en el árbol. */
export async function Catalog({ search, path = [] }: { search: Search; path?: CategoryNode[] }) {
  const raw = await search;
  const category = path.at(-1), parent = path.at(-2);
  const base = category ? `/categoria/${category.slug}` : '/catalogo';
  const q = one(raw.q).trim().slice(0, 80);
  const sort = ProductSort.safeParse(one(raw.sort)).data ?? 'default';
  const page = Math.min(10_000, Math.max(1, Math.trunc(Number(one(raw.page))) || 1));
  const params = new URLSearchParams({ pageSize: String(PAGE_SIZE), page: String(page), sort, ...(category ? { category: category.slug } : {}), ...(q ? { q } : {}) });
  const [result, { contact, tools }, tree] = await Promise.all([getProducts(params), getSite(), getCategories()]);
  const pages = result ? Math.max(1, Math.ceil(result.total / PAGE_SIZE)) : 0;
  if (!result || page > pages) notFound();

  const link = (to: number) => {
    const next = new URLSearchParams({ ...(q ? { q } : {}), ...(sort !== 'default' ? { sort } : {}), ...(to > 1 ? { page: String(to) } : {}) });
    return next.size ? `${base}?${next}` : base;
  };
  const title = category ? sentenceCase(category.name) : 'Catálogo';
  const lines = sellable(tree, tools.length > 0);
  // En celular, la segunda fila son las secciones de donde se está; en una que no tiene, sus hermanas
  const family = category && filled(category.children).length ? category : parent;
  const trail = path.length ? [{ href: '/catalogo', label: 'Catálogo' }, ...path.slice(0, -1).map((c) => ({ href: `/categoria/${c.slug}`, label: sentenceCase(c.name) }))] : [];

  return (
    <>
      <PageHead title={title} description={category?.description} trail={trail} aside={path[0] ? <Glyph name={path[0].name} className="w-40 lg:w-48" /> : null}>
        <form action={base} role="search" className="relative mt-7 w-full max-w-xl">
          <IconSearch size={22} aria-hidden className="pointer-events-none absolute top-1/2 left-5 -translate-y-1/2 text-mist" />
          <input key={q} type="search" name="q" defaultValue={q} maxLength={80} enterKeyHint="search" aria-label={category ? `Buscar en ${title}` : 'Buscar en el catálogo'} placeholder={category ? `Buscar en ${title.length > 22 ? 'esta categoría' : title}` : 'Netflix, internet, Free Fire…'} className="h-14 w-full rounded-full border border-white/20 bg-white/8 pr-6 pl-14 text-base text-white transition-colors duration-200 outline-none placeholder:text-mist hover:border-white/45 focus-visible:border-cyan focus-visible:bg-white/12 [&::-webkit-search-cancel-button]:invert" />
          {sort !== 'default' ? <input type="hidden" name="sort" value={sort} /> : null}
        </form>
      </PageHead>

      <Wrap className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-12 py-6 md:py-10 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <nav aria-label="Categorías" className="space-y-2.5 max-lg:mb-6 lg:sticky lg:top-24 lg:-ml-3 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:[scrollbar-width:thin]">
          <div className="space-y-2.5 lg:hidden">
            <Chips label="Líneas" nodes={lines} active={path[0]} first={{ href: '/catalogo', label: 'Todo', current: !category }} />
            {family ? <Chips label={`Secciones de ${sentenceCase(family.name)}`} nodes={family.children} active={category} first={{ href: `/categoria/${family.slug}`, label: `Todo ${sentenceCase(family.name)}`, current: family.id === category?.id }} /> : null}
          </div>
          <div className="max-lg:hidden">
            <Link href="/catalogo" aria-current={category ? undefined : 'page'} className={ROW}>Todo el catálogo</Link>
            <Tree nodes={lines} path={path} />
          </div>
        </nav>

        <div>
          <div className="mb-5 flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-3 md:mb-6">
            <p className="tnum text-muted" role="status">{plural(result.total, 'producto', 'productos')}{q ? <> para <Link href={sort === 'default' ? base : `${base}?sort=${sort}`} aria-label={`Quitar la búsqueda ${q}`} className="ml-1 inline-flex h-9 max-w-[60vw] items-center gap-1.5 rounded-full bg-brand-wash pr-2.5 pl-3.5 align-middle font-medium text-ink hover:bg-line"><span className="truncate">{q}</span><IconX size={16} aria-hidden className="shrink-0" /></Link></> : null}</p>
            {result.total > 1 ? <SortSelect value={sort} base={base} q={q} /> : null}
          </div>

          {result.items.length ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-5">{result.items.map((p, i) => <Card key={p.id} product={p} eager={i < 3} />)}</ul>
          ) : (
            <div className="rounded-3xl bg-ice px-6 py-16 text-center">
              <p className="font-display text-2xl font-medium tracking-[-0.02em] text-ink">{q ? 'No encontramos ese producto' : 'Aún no hay productos aquí'}</p>
              <p className="mx-auto mt-2 max-w-[44ch] text-text">Pregúntanos por WhatsApp: puede que lo tengamos y todavía no esté publicado.</p>
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <a href={whatsappLink(contact.whatsapp, q ? `Hola ATHENEA+, busco "${q}" y no lo vi en la página.` : undefined)} target="_blank" rel="noopener" className={siteButton('ink')}>Preguntar por WhatsApp</a>
                {category && q ? <Link href={`/catalogo?q=${encodeURIComponent(q)}`} className={siteButton('outline')}>Buscar en todo el catálogo</Link> : null}
              </div>
            </div>
          )}

          {pages > 1 ? (
            <nav aria-label="Páginas" className="mt-10 flex items-center justify-between gap-4 border-t border-line pt-6">
              {page > 1 ? <Link href={link(page - 1)} rel="prev" className={siteButton('outline', 'max-sm:px-4')}><IconArrowLeft size={18} aria-hidden />Anterior</Link> : <span className="w-28" />}
              <p className="tnum text-muted">Página {page} de {pages}</p>
              {page < pages ? <Link href={link(page + 1)} rel="next" className={siteButton('outline', 'max-sm:px-4')}>Siguiente<IconArrowRight size={18} aria-hidden /></Link> : <span className="w-28" />}
            </nav>
          ) : null}
        </div>
      </Wrap>
    </>
  );
}
