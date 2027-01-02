import type { ProductCard } from '@athenea/contracts';
import Link from 'next/link';
import { sentenceCase } from '@/lib/copy';
import { cop } from '@/lib/format';
import { optionLabel, optionsLine, productName, terms } from '@/lib/product';
import { NoPhoto, Photo } from './parts';

/** Rejilla de productos. Foto, nombre y precio comparten renglón con las tarjetas vecinas, sin huecos a mano. */
export const SHELF = 'grid gap-x-3 gap-y-4 md:gap-x-5 md:gap-y-6';

/**
 * El tamaño de la foto en la tarjeta. En celular va en `rem` y con la pantalla fina descartada antes: el navegador escoge las fotos
 * creyendo todavía que la página mide 980 px, y con `vw` bajaba cada una dos veces, la grande y después la justa.
 */
export const CARD_PHOTO = { upTo: 640, sizes: '(min-width: 1024px) 18rem, (min-width: 640px) and (max-resolution: 2.25dppx) 33vw, 10rem' };

/**
 * En celular va sin marco y con los mismos renglones en todas, sin recortar el nombre: así ninguna queda con un hueco por lo que trae la vecina.
 * `known`: la página ya dice de qué categoría es, y la tarjeta no lo repite.
 */
export function Card({ product, eager, known = false }: { product: ProductCard; eager: boolean | 'soon'; known?: boolean }) {
  const { title, detail } = productName(product.name);
  const { minPrice: min, maxPrice: max } = product;
  const ranged = max !== null && max !== min;
  const days = terms(product.options), options = days ? '' : optionsLine(product.options);
  return (
    <li className="row-span-3 grid grid-rows-subgrid gap-y-0">
      {/* La ficha la adelanta `Ahead`, de lo que alguien se queda mirando: no las 24 de golpe */}
      <Link href={`/producto/${product.slug}`} prefetch={false} className="card group row-span-3 grid grid-rows-subgrid gap-y-0 rounded-2xl sm:rounded-[1.375rem] sm:border sm:border-line sm:bg-white sm:p-2">
        <span className="relative block aspect-square overflow-hidden rounded-2xl bg-night">
          {product.imageUrl ? <Photo src={product.imageUrl} alt="" eager={eager} {...CARD_PHOTO} under={product.mini ?? undefined} /> : <NoPhoto category={product.category.name} />}
        </span>
        <span className="block px-0.5 pt-2.5 sm:px-2.5 sm:pt-4">
          <span className="line-clamp-4 leading-snug font-medium text-ink [overflow-wrap:anywhere] group-hover:text-brand sm:line-clamp-2">{title}</span>
          <span className="mt-0.5 line-clamp-3 text-sm leading-snug text-muted sm:line-clamp-2">{detail ?? (known ? null : sentenceCase(product.category.name))}</span>
        </span>
        <span className="block px-0.5 pt-1.5 pb-2 sm:px-2.5 sm:pt-3 sm:pb-2.5">
          {!product.available ? <span className="block font-medium text-muted">Agotado por ahora</span>
            : min === null ? <span className="block font-medium text-muted">Consultar precio</span>
            : (
              <span className="tnum flex flex-wrap items-baseline gap-x-1.5 leading-tight">
                {ranged ? <span className="text-sm text-muted sm:hidden">Desde</span> : null}
                <span className="font-display text-item text-ink">{cop(min)}</span>
                {ranged ? <span className="text-sm text-muted max-sm:hidden">a {cop(max)}</span> : null}
              </span>
            )}
          {days ? <span className="tnum mt-0.5 block text-sm leading-snug text-muted sm:hidden">{days.length > 1 ? `${days[0]} a ` : ''}{optionLabel(`${days.at(-1)} días`)}</span> : null}
          {days ? (
            <span className="tnum mt-2.5 flex flex-wrap gap-1 text-sm leading-none text-text max-sm:hidden">
              {days.map((d, i) => <span key={d} className="rounded-md bg-ice px-1.5 py-1.5">{d}{i === days.length - 1 ? (d === 1 ? ' día' : ' días') : null}</span>)}
            </span>
          ) : options ? <span className="mt-0.5 line-clamp-1 text-sm leading-snug text-muted sm:mt-2 sm:line-clamp-2">{options}</span> : null}
        </span>
      </Link>
    </li>
  );
}
