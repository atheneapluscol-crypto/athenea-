import type { ProductCard } from '@athenea/contracts';
import Link from 'next/link';
import { sentenceCase } from '@/lib/copy';
import { cop } from '@/lib/format';
import { optionsLine, productName, terms } from '@/lib/product';
import { getMini } from '@/lib/public-api';
import { NoPhoto, Photo } from './parts';

/** Rejilla de productos. Foto, nombre y precio comparten renglón con las tarjetas vecinas, sin huecos a mano. */
export const SHELF = 'grid gap-x-3 gap-y-4 md:gap-x-5 md:gap-y-6';

/** El tamaño de la foto en la tarjeta. */
export const CARD_PHOTO = { upTo: 640, sizes: '(min-width: 1024px) 18rem, (min-width: 640px) 33vw, calc(50vw - 2.375rem)' };

export async function Card({ product, eager }: { product: ProductCard; eager: boolean | 'soon' }) {
  const { title, detail } = productName(product.name);
  const { minPrice: min, maxPrice: max } = product;
  const days = terms(product.options), options = days ? '' : optionsLine(product.options);
  return (
    <li className="row-span-3 grid grid-rows-subgrid gap-y-0">
      {/* La ficha la adelanta `Ahead`, de lo que alguien se queda mirando: no las 24 de golpe */}
      <Link href={`/producto/${product.slug}`} prefetch={false} className="card group row-span-3 grid grid-rows-subgrid gap-y-0 rounded-[1.375rem] border border-line bg-white p-1.5 sm:p-2">
        <span className="relative block aspect-square overflow-hidden rounded-2xl bg-night">
          {product.imageUrl ? <Photo src={product.imageUrl} alt="" eager={eager} {...CARD_PHOTO} under={await getMini(product.imageUrl)} /> : <NoPhoto category={product.category.name} />}
        </span>
        <span className="block px-2 pt-3 sm:px-2.5 sm:pt-4">
          <span className="line-clamp-2 leading-snug font-medium text-ink [overflow-wrap:anywhere] group-hover:text-brand">{title}</span>
          <span className="mt-0.5 line-clamp-2 text-sm leading-snug text-muted">{detail ?? sentenceCase(product.category.name)}</span>
        </span>
        <span className="block px-2 pt-2.5 pb-2 sm:px-2.5 sm:pt-3 sm:pb-2.5">
          {!product.available ? <span className="block font-medium text-muted">Agotado por ahora</span>
            : min === null ? <span className="block font-medium text-muted">Consultar precio</span>
            : (
              <span className="tnum flex flex-wrap items-baseline gap-x-1.5 leading-tight">
                <span className="font-display text-item text-ink">{cop(min)}</span>
                {max !== null && max !== min ? <span className="text-sm text-muted">a {cop(max)}</span> : null}
              </span>
            )}
          {days ? (
            <span className="tnum mt-2.5 flex flex-wrap gap-1 text-sm leading-none text-text">
              {days.map((d, i) => <span key={d} className="rounded-md bg-ice px-1.5 py-1.5">{d}{i === days.length - 1 ? (d === 1 ? ' día' : ' días') : null}</span>)}
            </span>
          ) : options ? <span className="mt-2 line-clamp-2 text-sm leading-snug text-muted">{options}</span> : null}
        </span>
      </Link>
    </li>
  );
}
