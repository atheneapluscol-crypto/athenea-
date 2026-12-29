import type { CategoryNode } from '@athenea/contracts';
import { IconArrowLeft, IconArrowRight, IconX } from '@tabler/icons-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { preload } from 'react-dom';
import { breakable, sentenceCase } from '@/lib/copy';
import { plural } from '@/lib/format';
import { listingUrl, type Sort, SORTS } from '@/lib/listing-url';
import { avifSet, picture } from '@/lib/picture';
import { getCategories, getProducts, getSite, opening, sellable } from '@/lib/public-api';
import { Back } from './back';
import { Card, CARD_PHOTO, SHELF } from './card';
import { Contact } from './channels';
import { Glyph } from './glyphs';
import type { Coming } from './lines';
import { Arrow, headline, NoPhoto, Photo, Search as SearchBox, siteButton, Trail, Wrap } from './parts';
import { Prose } from './prose';
import { Rail } from './rail';
import { SortMenu } from './sort-menu';

const PAGE_SIZE = 24;
/** Cuántas fotos se ven sin bajar. */
const IN_SIGHT = 6;
const filled = (nodes: CategoryNode[]) => nodes.filter((c) => c.productCount > 0);

/** En computador, las líneas de negocio siempre arriba, en el mismo sitio y el mismo orden: elegir no abre ni corre nada. */
const LinesBar = ({ lines, path }: { lines: CategoryNode[]; path: CategoryNode[] }) => (
  <nav aria-label="Líneas" className="sticky top-16 z-20 border-b border-line bg-white max-lg:hidden">
    <Wrap><Rail className="-mx-2 flex justify-between overflow-x-auto [scrollbar-width:none]">
      {[null, ...lines].map((c) => (
        <li key={c?.id ?? 'todo'}>
          <Link href={c ? `/categoria/${c.slug}` : '/catalogo'} aria-current={path[0]?.id !== c?.id ? undefined : path.length > 1 ? 'true' : 'page'} className="flex h-14 items-center gap-1.5 border-b-2 border-transparent px-2 font-medium whitespace-nowrap text-muted -outline-offset-2 transition-colors duration-150 hover:text-ink aria-[current]:border-ink aria-[current]:text-ink">
            {c ? <Glyph name={c.name} eager className="size-5 shrink-0 object-contain max-xl:hidden" /> : null}{c ? sentenceCase(c.name) : 'Todo'}
          </Link>
        </li>
      ))}
    </Rail></Wrap>
  </nav>
);

/** En celular, las líneas en cuadros, todas a la vista y sin deslizar nada. En computador están en la barra. Lo que está por llegar ocupa lo que quede de la última fila. */
const Lines = ({ lines, soon }: { lines: CategoryNode[]; soon: Coming }) => (
  <ul className="grid grid-cols-3 gap-2 md:grid-cols-4">
    {lines.map((c) => (
      <li key={c.id}>
        <Link href={`/categoria/${c.slug}`} className="flex h-full flex-col items-center gap-2 rounded-2xl bg-ice px-1 pt-3.5 pb-3 text-center text-sm leading-tight font-medium text-ink transition-colors duration-150 active:bg-line">
          <Glyph name={c.name} eager className="size-12 object-contain" />{breakable(sentenceCase(c.name))}
        </Link>
      </li>
    ))}
    {soon ? (
      <li className={`tile-soon flex items-center gap-3 rounded-2xl py-3 pr-2 pl-3 ${['col-span-3', 'col-span-2', ''][lines.length % 3]} md:col-span-1`}>
        <Glyph piece="soon" eager className={`size-14 shrink-0 object-contain ${lines.length % 3 === 2 ? 'max-md:hidden' : ''}`} />
        <p className="text-sm leading-tight"><span className="block font-medium text-balance text-ink">{soon.title}</span><span className="mt-1 block text-muted">Próximamente</span></p>
      </li>
    ) : null}
  </ul>
);

const DOOR_PHOTO = { sizes: '(min-width: 1024px) 17rem, 30vw', upTo: 640 };
/** Columnas en celular según cuántas sean, para que se vean todas y los productos empiecen en la misma pantalla. */
const across = (count: number) => (count > 6 ? 'grid-cols-3 min-[24rem]:grid-cols-4 md:grid-cols-6' : count === 4 ? 'grid-cols-4 md:grid-cols-6 lg:grid-cols-4' : count === 3 ? 'grid-cols-3 md:grid-cols-6 lg:grid-cols-4' : 'grid-cols-3 md:grid-cols-6');
/** Las secciones de una línea, todas a la vista, con la imagen que les puso el dueño: se reconocen por el logo antes de leer. */
const Doors = ({ nodes }: { nodes: CategoryNode[] }) => (
  <ul className={`grid gap-x-2.5 gap-y-3.5 lg:gap-x-5 lg:gap-y-6 ${across(nodes.length)}`}>
    {nodes.map((c, i) => {
      const door = (
        <>
          {/* Se recorta por arriba: ahí las imágenes repiten el logo de la página */}
          <span className="relative block aspect-[5/4] overflow-hidden rounded-2xl bg-night lg:aspect-[4/3]">{c.imageUrl ? <Photo src={c.imageUrl} alt="" {...DOOR_PHOTO} eager={i < 12} className="object-[50%_88%]" /> : <NoPhoto category={c.name} />}</span>
          <span className="mt-1.5 block text-sm leading-tight font-medium text-ink group-hover:text-brand lg:mt-2.5 lg:text-base lg:leading-snug">{breakable(sentenceCase(c.name))}</span>
        </>
      );
      return <li key={c.id}><Link href={`/categoria/${c.slug}`} className="group block rounded-2xl max-lg:text-center">{door}<span className="tnum block text-sm text-muted max-lg:hidden">{plural(c.productCount, 'producto', 'productos')}</span></Link></li>;
    })}
  </ul>
);

/** Lo que habrá en una línea por abrir. Solo los nombres: aún no hay nada que ver ni a dónde entrar. */
const Ahead = ({ nodes }: { nodes: CategoryNode[] }) => (
  <ul className="grid grid-cols-2 gap-x-5 md:grid-cols-3 md:gap-x-10">
    {nodes.map((c) => <li key={c.id} className="border-b border-line py-3.5 leading-snug font-medium text-ink lg:py-5 lg:font-display lg:text-item">{breakable(sentenceCase(c.name))}</li>)}
  </ul>
);

/** En computador, las secciones de una línea, para pasar de una a otra. */
const Sections = ({ of, active }: { of: CategoryNode; active: CategoryNode }) => (
  <Wrap className="pt-6 max-lg:hidden"><nav aria-label={`Secciones de ${sentenceCase(of.name)}`}><ul className="flex flex-wrap gap-2">
    {[of, ...filled(of.children)].map((c) => (
      <li key={c.id}><Link href={`/categoria/${c.slug}`} aria-current={c.id === active.id ? 'page' : undefined} className="inline-flex h-10 items-center rounded-full border border-line-strong px-4 whitespace-nowrap transition-colors duration-150 hover:border-ink aria-[current]:border-ink aria-[current]:bg-ink aria-[current]:text-white">{c === of ? 'Todo ' : ''}{sentenceCase(c.name)}</Link></li>
    ))}
  </ul></nav></Wrap>
);

/** Catálogo completo, o una categoría si llega su ruta en el árbol. */
export async function Catalog({ path = [], q = '', sort = 'default', page = 1 }: { path?: CategoryNode[]; q?: string; sort?: Sort; page?: number }) {
  const category = path.at(-1), parent = path.at(-2);
  const here = { category: category?.slug, q, sort };
  const params = new URLSearchParams({ pageSize: String(PAGE_SIZE), page: String(page), sort, ...(category ? { category: category.slug } : {}), ...(q ? { q } : {}) });
  // Si la búsqueda falla, lo demás de la página sigue en pie. Sin búsqueda sí se lanza: así se conserva la última versión buena
  const [found, { tools, soon }, tree] = await Promise.all([getProducts(params).catch((error) => { if (!q) throw error; return 'failed' as const; }), getSite(), getCategories()]);
  const failed = found === 'failed', result = failed ? { items: [], total: 0 } : found;
  const pages = result ? Math.max(1, Math.ceil(result.total / PAGE_SIZE)) : 0;
  if (!result || (page > pages && !failed)) notFound();

  // Una línea por abrir muestra todas sus secciones y dónde preguntar
  const unopened = !!category && !parent && !q && opening(category);
  const inside = category ? (unopened ? category.children : filled(category.children)) : [];
  // Las líneas y las puertas son la entrada: en una búsqueda o en la segunda página ya se sabe qué se quiere
  const entry = !q && page === 1, index = entry && !category, doors = entry && inside.length > 0;
  const first = index || doors;

  // Estas fotos vienen con la lista aunque solo se haya adelantado: al abrirla ya están. En celular, donde cada dato
  // cuesta, solo las del catálogo; las de una categoría, al abrirla. Con otros `sizes`: React toma dos avisos iguales por uno
  const hint = category ? { imageSizes: '(min-width: 1024px) 18rem, 33vw', media: '(hover: hover)' } : { imageSizes: CARD_PHOTO.sizes, fetchPriority: 'high' as const };
  const ahead = (src: string | null, { sizes, upTo }: typeof CARD_PHOTO, how: object) => {
    const avif = src && avifSet(src, upTo);
    if (avif) preload(picture(src, sizes, upTo).src, { as: 'image', type: 'image/avif', imageSrcSet: avif, ...how });
  };
  if (doors && !unopened) for (const c of inside) ahead(c.imageUrl, DOOR_PHOTO, { imageSizes: DOOR_PHOTO.sizes, media: '(hover: hover)' });
  for (const p of result.items.slice(0, doors ? 4 : IN_SIGHT)) ahead(p.imageUrl, CARD_PHOTO, hint);

  const title = category ? sentenceCase(category.name) : 'Catálogo', about = entry ? category?.description : null;
  const lines = sellable(tree, tools.length > 0);
  // Las secciones de donde se está; en una que no tiene, sus hermanas
  const family = inside.length ? category : parent;

  // A dónde se vuelve en celular: de una búsqueda, a donde se hizo; de una categoría, a la que la contiene
  const above = q ? category : parent, up = above ? { href: `/categoria/${above.slug}`, to: sentenceCase(above.name) } : { href: '/catalogo', to: 'Catálogo' };

  return (
    <>
      <LinesBar lines={lines} path={path} />
      {index ? null : <Back {...up} title={q ? 'Resultados' : category ? title : 'Todos los productos'} />}
      {category && family && !doors ? <Sections of={family} active={category} /> : null}
      {/* En celular, donde hay secciones para escoger, solo están ellas y los productos */}
      <Wrap className={`pt-4 lg:pt-10 ${doors ? 'max-lg:hidden' : ''}`}>
        {path.length > 2 ? <Trail items={path.slice(0, -1).map((c) => ({ href: `/categoria/${c.slug}`, label: sentenceCase(c.name) }))} look="light" className="mb-3 max-lg:hidden" /> : null}
        <div className="flex flex-col gap-x-12 gap-y-5 md:flex-row md:items-start md:justify-between">
          <div className={`min-w-0 ${index ? 'max-lg:sr-only' : about ? '' : 'max-lg:hidden'}`}>
            <h1 className={`${headline(title, 48, 'text-ink')} ${index ? '' : 'max-lg:hidden'}`}>{title}</h1>
            {about ? <Prose text={about} className="lg:mt-5" /> : null}
            {index && soon ? <p className="mt-3 text-lead text-text max-lg:hidden">Próximamente: {soon.title}.</p> : null}
          </div>
          {unopened ? null : <SearchBox key={q} action="/buscar" className="shrink-0 md:mt-1.5 md:w-96" defaultValue={q} label={category ? `Buscar en ${title}` : 'Buscar en el catálogo'} placeholder={category ? `Buscar en ${title.length > 22 ? 'esta categoría' : title}` : 'Netflix, internet, Free Fire…'}>
            {category ? <input type="hidden" name="en" value={category.slug} /> : null}
            {sort !== 'default' ? <input type="hidden" name="orden" value={SORTS[sort].slug} /> : null}
          </SearchBox>}
        </div>
      </Wrap>

      {index ? <Wrap className="pt-4 lg:hidden"><nav aria-label="Todas las líneas"><Lines lines={lines} soon={soon} /></nav></Wrap> : null}
      {unopened ? (
        <Wrap className="pt-4 lg:pt-9">
          <div className="flex flex-col gap-x-10 gap-y-5 rounded-3xl bg-ice p-6 md:flex-row md:items-center md:justify-between lg:px-8 lg:py-7">
            <div><h2 className="font-display text-item text-ink">Estamos subiendo los productos</h2><p className="mt-1.5 max-w-[52ch] text-pretty text-text">Esto es lo que vas a encontrar. Mientras tanto, pregúntanos por chat qué hay y cuánto cuesta.</p></div>
            <Contact message={`Hola ATHENEA+, quiero saber qué productos hay en ${title}.`} className={siteButton('ink', 'shrink-0')}>Preguntar por chat</Contact>
          </div>
        </Wrap>
      ) : null}
      {doors ? <Wrap className={`${unopened ? 'pt-6 pb-14 lg:pb-24' : 'pt-4'} lg:pt-9`}><nav aria-label={`Todo en ${title}`}>{unopened ? <Ahead nodes={inside} /> : <Doors nodes={inside} />}</nav></Wrap> : null}

      {unopened ? null : <Wrap className={`pb-10 md:pb-16 ${first ? 'pt-6' : 'pt-4'} ${doors ? 'lg:pt-14' : 'lg:pt-9'}`}>
        <div>
          <div className={`flex flex-wrap items-center justify-between gap-x-6 md:mb-6 lg:min-h-11 lg:gap-y-3 ${first ? 'mb-3.5' : 'mb-5 min-h-11 gap-y-3'}`}>
            {first ? <h2 className={`font-display text-item text-ink lg:text-piece ${index ? 'lg:hidden' : ''}`}>Todos los productos</h2> : null}
            <p className={`tnum text-muted lg:mr-auto ${first ? '' : 'mr-auto'}`} role="status">{failed ? 'Búsqueda' : plural(result.total, 'producto', 'productos')}{q ? <span className="max-lg:hidden"> para <Link href={listingUrl({ ...here, q: undefined })} aria-label={`Quitar la búsqueda ${q}`} className="ml-1 inline-flex h-9 max-w-[60vw] items-center gap-1.5 rounded-full bg-brand-wash pr-2.5 pl-3.5 align-middle font-medium text-ink hover:bg-line"><span className="truncate">{q}</span><IconX size={16} aria-hidden className="shrink-0" /></Link></span> : null}</p>
            {result.total > 1 ? <div className={first ? 'max-lg:hidden' : undefined}><SortMenu value={sort} category={category?.slug} q={q} /></div> : null}
          </div>

          {result.items.length ? (
            <ul className={`${SHELF} grid-cols-2 sm:grid-cols-3 lg:grid-cols-4`}>{result.items.map((p, i) => <Card key={p.id} product={p} known={p.category.slug === category?.slug} eager={i < IN_SIGHT || 'soon'} />)}</ul>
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
          {doors && about ? <Prose text={about} className="pt-10 lg:hidden" /> : null}
        </div>
      </Wrap>}
    </>
  );
}
