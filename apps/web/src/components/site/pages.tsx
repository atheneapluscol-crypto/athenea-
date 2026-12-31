import { IconArrowLeft, IconArrowRight } from '@tabler/icons-react';
import Link from 'next/link';
import { count } from '@/lib/format';
import { listingUrl, pagesNear, type Listing } from '@/lib/listing-url';
import { siteButton } from './parts';

/** Para moverse por una lista larga: la primera, la última y las de al lado. En celular caben la primera, donde se está y la última; las de al lado son las flechas. */
export function Pages({ page, pages, ...here }: Listing & { page: number; pages: number }) {
  const near = pagesNear(page, pages);
  const step = (to: number, rel: 'prev' | 'next', text: string, Icon: typeof IconArrowLeft) => {
    const look = 'max-md:w-12 max-md:px-0 md:w-36';
    return to < 1 || to > pages ? <span className="h-12 w-12 shrink-0 md:w-36" /> : (
      <Link href={listingUrl({ ...here, page: to })} rel={rel} aria-label={text} className={siteButton('outline', look)}>
        {rel === 'next' ? <span className="max-md:hidden">{text}</span> : null}<Icon size={20} aria-hidden />{rel === 'prev' ? <span className="max-md:hidden">{text}</span> : null}
      </Link>
    );
  };
  // `data-far`: hay muchas y casi nadie las abre; `Ahead` las adelanta al acercarse, no por estar a la vista
  const number = (n: number) => (
    <li key={n} className={n === 1 || n === page || n === pages ? '' : 'max-sm:hidden'}>
      <Link href={listingUrl({ ...here, page: n })} prefetch={false} data-far="" aria-label={`Página ${n}`} aria-current={n === page ? 'page' : undefined} className="grid h-11 min-w-11 place-items-center rounded-full px-2.5 font-medium text-text transition-colors duration-150 hover:bg-ice aria-[current]:bg-ink aria-[current]:text-white">{count(n)}</Link>
    </li>
  );
  /** Lo que se salta: `only`, si solo se salta en celular. */
  const gap = (key: string, only: boolean) => <li key={key} aria-hidden className={`w-5 text-center text-muted ${only ? 'sm:hidden' : ''}`}>…</li>;
  return (
    <nav aria-label="Páginas" className="mt-10 flex items-center justify-between gap-2 border-t border-line pt-6">
      {step(page - 1, 'prev', 'Anterior', IconArrowLeft)}
      <ul className="tnum flex items-center gap-1">
        {number(1)}
        {page > 2 ? gap('antes', near[0]! <= 2) : null}
        {near.map(number)}
        {page < pages - 1 ? gap('después', near.at(-1)! >= pages - 1) : null}
        {number(pages)}
      </ul>
      {step(page + 1, 'next', 'Siguiente', IconArrowRight)}
    </nav>
  );
}
