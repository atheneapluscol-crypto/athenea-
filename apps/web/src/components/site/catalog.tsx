import type { CategoryNode } from '@athenea/contracts';
import { IconArrowLeft, IconArrowRight, IconX } from '@tabler/icons-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { preload } from 'react-dom';
import { sentenceCase } from '@/lib/copy';
import { plural } from '@/lib/format';
import { listingUrl, type Sort, SORTS } from '@/lib/listing-url';
import { avifSet, picture } from '@/lib/picture';
import { getCategories, getProducts, getSite, sellable } from '@/lib/public-api';
import { Card, CARD_PHOTO, SHELF } from './card';
import { Contact } from './channels';
import { Glyph } from './glyphs';
import { PageHead, Search as SearchBox, siteButton, Wrap } from './parts';
import { SortMenu } from './sort-menu';

const PAGE_SIZE = 24;
/** Cuántas fotos se ven sin bajar. */
const IN_SIGHT = 6;
const filled = (nodes: CategoryNode[]) => nodes.filter((c) => c.productCount > 0);

const ROW = 'flex min-h-10 items-center justify-between gap-3 rounded-lg px-3 py-1.5 leading-snug transition-colors duration-150 hover:bg-ice aria-[current=page]:bg-brand-wash aria-[current=page]:font-medium aria-[current=page]:text-ink';

/** Filtro por categoría en computador: el árbol, abierto solo por donde se está. */
function Tree({ nodes, path, depth = 0 }: { nodes: CategoryNode[]; path: CategoryNode[]; depth?: number }) {
  return (
    <ul className={depth ? 'my-1 ml-3 border-l border-line pl-2' : 'mt-0.5'}>
      {filled(nodes).map((c) => (
        <li key={c.id}>
          <Link href={`/categoria/${c.slug}`} aria-current={path.at(-1)?.id === c.id ? 'page' : undefined} className={ROW}>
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
export async function Catalog({ path = [], q = '', sort = 'default', page = 1 }: { path?: CategoryNode[]; q?: string; sort?: Sort; page?: number }) {
  const category = path.at(-1), parent = path.at(-2);
  const here = { category: category?.slug, q, sort };
  const params = new URLSearchParams({ pageSize: String(PAGE_SIZE), page: String(page), sort, ...(category ? { category: category.slug } : {}), ...(q ? { q } : {}) });
  // Si la búsqueda falla, lo demás de la página sigue en pie. Sin búsqueda sí se lanza: así se conserva la última versión buena
  const [found, { tools }, tree] = await Promise.all([getProducts(params).catch((error) => { if (!q) throw error; return 'failed' as const; }), getSite(), getCategories()]);
  const failed = found === 'failed', result = failed ? { items: [], total: 0 } : found;
  const pages = result ? Math.max(1, Math.ceil(result.total / PAGE_SIZE)) : 0;
  if (!result || (page > pages && !failed)) notFound();

  // Estas fotos vienen con la lista aunque solo se haya adelantado: al abrirla ya están. En celular, donde cada dato
  // cuesta, solo las del catálogo; las de una categoría, al abrirla. Con otros `sizes`: React toma dos avisos iguales por uno
  const hint = category ? { imageSizes: '(min-width: 1024px) 18rem, 33vw', media: '(hover: hover)' } : { imageSizes: CARD_PHOTO.sizes, fetchPriority: 'high' as const };
  for (const { imageUrl: src } of result.items.slice(0, IN_SIGHT)) {
    const avif = src && avifSet(src, CARD_PHOTO.upTo);
    if (avif) preload(picture(src, CARD_PHOTO.sizes, CARD_PHOTO.upTo).src, { as: 'image', type: 'image/avif', imageSrcSet: avif, ...hint });
  }

  const title = category ? sentenceCase(category.name) : 'Catálogo';
  const lines = sellable(tree, tools.length > 0);
  // En celular, la segunda fila son las secciones de donde se está; en una que no tiene, sus hermanas
  const family = category && filled(category.children).length ? category : parent;
  const trail = path.length ? [{ href: '/catalogo', label: 'Catálogo' }, ...path.slice(0, -1).map((c) => ({ href: `/categoria/${c.slug}`, label: sentenceCase(c.name) }))] : [];

  return (
    <>
      <PageHead title={title} description={category?.description} trail={trail} figure={path[0] ? <Glyph name={path[0].name} eager className="size-12 shrink-0 md:size-16" /> : null}>
        <SearchBox key={q} action="/buscar" className="md:w-96" defaultValue={q} label={category ? `Buscar en ${title}` : 'Buscar en el catálogo'} placeholder={category ? `Buscar en ${title.length > 22 ? 'esta categoría' : title}` : 'Netflix, internet, Free Fire…'}>
          {category ? <input type="hidden" name="en" value={category.slug} /> : null}
          {sort !== 'default' ? <input type="hidden" name="orden" value={SORTS[sort].slug} /> : null}
        </SearchBox>
      </PageHead>

      <Wrap className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-12 pt-6 pb-10 md:pt-10 md:pb-16 lg:grid-cols-[14rem_minmax(0,1fr)]">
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
            <p className="tnum text-muted" role="status">{failed ? 'Búsqueda' : plural(result.total, 'producto', 'productos')}{q ? <> para <Link href={listingUrl({ ...here, q: undefined })} aria-label={`Quitar la búsqueda ${q}`} className="ml-1 inline-flex h-9 max-w-[60vw] items-center gap-1.5 rounded-full bg-brand-wash pr-2.5 pl-3.5 align-middle font-medium text-ink hover:bg-line"><span className="truncate">{q}</span><IconX size={16} aria-hidden className="shrink-0" /></Link></> : null}</p>
            {result.total > 1 ? <SortMenu value={sort} category={category?.slug} q={q} /> : null}
          </div>

          {result.items.length ? (
            <ul className={`${SHELF} grid-cols-2 sm:grid-cols-3`}>{result.items.map((p, i) => <Card key={p.id} product={p} eager={i < IN_SIGHT || 'soon'} />)}</ul>
          ) : (
            <div className="rounded-3xl bg-ice px-6 py-16 text-center">
              <p className="font-display text-piece text-ink">{failed ? 'No pudimos buscar en este momento' : q ? 'No encontramos ese producto' : 'Aún no hay productos aquí'}</p>
              <p className="mx-auto mt-2 max-w-[44ch] text-text">{failed ? 'Intenta de nuevo en unos segundos, o pregúntanos por chat.' : 'Pregúntanos por chat: puede que lo tengamos y todavía no esté publicado.'}</p>
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <Contact message={q ? `Hola ATHENEA+, busco "${q}"${failed ? '.' : ' y no lo vi en la página.'}` : undefined} className={siteButton('ink')}>Preguntar por chat</Contact>
                {category && q ? <Link href={listingUrl({ q })} className={siteButton('outline')}>Buscar en todo el catálogo</Link> : null}
              </div>
            </div>
          )}

          {pages > 1 ? (
            <nav aria-label="Páginas" className="mt-10 flex items-center justify-between gap-4 border-t border-line pt-6">
              {page > 1 ? <Link href={listingUrl({ ...here, page: page - 1 })} rel="prev" className={siteButton('outline', 'max-sm:px-4')}><IconArrowLeft size={20} aria-hidden />Anterior</Link> : <span className="w-28" />}
              <p className="tnum text-muted">Página {page} de {pages}</p>
              {page < pages ? <Link href={listingUrl({ ...here, page: page + 1 })} rel="next" className={siteButton('outline', 'max-sm:px-4')}>Siguiente<IconArrowRight size={20} aria-hidden /></Link> : <span className="w-28" />}
            </nav>
          ) : null}
        </div>
      </Wrap>
    </>
  );
}
