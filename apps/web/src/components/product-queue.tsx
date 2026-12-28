'use client';
import { IconArrowLeft, IconCheck } from '@tabler/icons-react';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { sentenceCase } from '@/lib/copy';
import { count, price } from '@/lib/format';
import { useUrlState } from '@/lib/hooks';
import { productName } from '@/lib/product';
import { useProductHref, useProductList } from '@/lib/product-list';
import { byPerson, useOthers } from '@/lib/together';
import { ISSUES, STATUSES } from './labels';
import { More } from './more';
import { Picker } from './picker';
import { Faces } from './together';
import { Failed, Search, Skeleton, Thumb, cx } from './ui';

/** La lista al lado de la ficha: se pasa de un producto a otro sin salir. */
export function ProductQueue({ current }: { current: string }) {
  const [, set] = useUrlState(), others = useOthers();
  const href = useProductHref();
  const { items, counts, filters, error, refetch, isPending, isPlaceholderData, hasNextPage, isFetchingNextPage, fetchNextPage } = useProductList();
  const active = useRef<HTMLAnchorElement>(null), box = useRef<HTMLDivElement>(null);
  const ready = items.length > 0;
  useEffect(() => { active.current?.scrollIntoView({ block: 'nearest' }); }, [current, ready]);
  return (
    <aside aria-label="Lista de productos" className="sticky top-6 flex h-[calc(100dvh-3.75rem)] flex-col self-start max-xl:hidden">
      <Link href={href()} scroll={false} className="mb-3 -ml-1 inline-flex h-9 items-center gap-1.5 self-start rounded-lg px-1 font-medium text-ink hover:text-brand"><IconArrowLeft size={18} aria-hidden />Catálogo</Link>
      <Search value={filters.q} onSearch={(q) => set({ q })} placeholder="Buscar" />
      <div className="mt-1.5 flex gap-1">
        <Picker quiet label="Estado" value={filters.status} onChange={(estado) => set({ estado })} options={STATUSES.map((s) => ({ ...s, count: s.value ? counts?.[s.value] : counts && counts.DRAFT + counts.ACTIVE + counts.ARCHIVED }))} />
        <Picker quiet label="Qué le falta" placeholder="Qué le falta" align="right" className="ml-auto" value={filters.issue} onChange={(falta) => set({ falta })} options={ISSUES} />
      </div>
      <div ref={box} className={cx('mt-2 -mr-3 min-h-0 flex-1 overflow-y-auto border-t border-line pt-2 pr-2 transition-opacity duration-150 [scrollbar-width:thin]', isPlaceholderData && 'opacity-60')}>
        {error ? <Failed error={error} retry={() => void refetch()} /> : isPending ? <div className="space-y-3 pt-1">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div> : ready ? (
          <ul className="space-y-0.5">
            {items.map((p) => {
              const here = p.id === current, { title, detail } = productName(p.name);
              return (
                <li key={p.id}>
                  <Link ref={here ? active : undefined} href={href(p.id)} aria-current={here ? 'true' : undefined} title={p.name} className={cx('flex scroll-my-2 items-center gap-3 rounded-xl p-2 -outline-offset-2 transition-colors duration-150', here ? 'bg-brand-wash' : 'hover:bg-canvas')}>
                    <Thumb src={p.imageUrls[0]} className="size-11" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink">{title}</span>
                      <span className="flex justify-between gap-3 text-xs text-muted"><span className="truncate">{detail ?? sentenceCase(p.category.name)}</span><span className="tnum shrink-0">{price(p.minPrice)}</span></span>
                    </span>
                    {p.status === 'DRAFT' && filters.status !== 'DRAFT' ? <span title="Borrador" className="size-2 shrink-0 rounded-full bg-warn"><span className="sr-only">Borrador</span></span> : null}
                    <Faces people={p.id === current ? [] : byPerson(others.filter((o) => o.path === `/panel/productos/${p.id}` && !o.away))} size="size-6 text-[0.625rem]" most={2} />
                    {p.reviewedAt && filters.issue !== 'no_review' ? <IconCheck size={16} aria-label={`Revisado por ${p.reviewedBy}`} className="shrink-0 text-ok" /> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : <p className="px-2 py-6 text-muted">{filters.status === 'DRAFT' && !filters.q ? 'No quedan borradores.' : filters.issue === 'no_review' && !filters.q ? 'Ya están todos revisados.' : 'Nada coincide.'}</p>}
        <More when={hasNextPage && !isFetchingNextPage} load={() => void fetchNextPage()} root={box} />
      </div>
      {ready ? <p className="sr-only" role="status">{count(items.length)} productos en la lista</p> : null}
    </aside>
  );
}
