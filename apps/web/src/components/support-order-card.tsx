'use client';
import type { SupportOrder, SupportOrderItem } from '@athenea/contracts';
import { IconArrowUpRight, IconPackage } from '@tabler/icons-react';
import Link from 'next/link';
import { cop } from '@/lib/format';
import { small } from '@/lib/picture';
import { ORDER_STATUS_META } from '@/lib/support';

export function ProductThumb({
  item,
  size = 'md',
}: {
  item: Pick<SupportOrderItem, 'imageUrl' | 'productName'>;
  size?: 'md' | 'hero';
}) {
  if (size === 'hero') {
    if (item.imageUrl) {
      return (
        <img
          src={small(item.imageUrl, 640)}
          alt={item.productName}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="aspect-square w-full rounded-xl border border-line/60 bg-wash object-cover"
        />
      );
    }
    return (
      <span className="grid aspect-square w-full place-items-center rounded-xl border border-line/60 bg-wash text-muted">
        <IconPackage size={24} aria-hidden />
      </span>
    );
  }

  if (item.imageUrl) {
    return (
      <span className="block size-12 shrink-0 overflow-hidden rounded-xl border border-line bg-wash">
        <img
          src={small(item.imageUrl, 160)}
          alt={item.productName}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="size-full object-cover"
        />
      </span>
    );
  }
  return (
    <span className="grid size-12 shrink-0 place-items-center rounded-xl border border-line bg-wash text-muted">
      <IconPackage size={20} aria-hidden />
    </span>
  );
}

function ItemDetails({
  item,
  linkProducts,
  onNavigate,
  showPrice,
}: {
  item: SupportOrderItem;
  linkProducts: boolean;
  onNavigate?: () => void;
  showPrice: boolean;
}) {
  const lineTotal = item.unitPrice !== null ? item.unitPrice * item.quantity : null;
  const details = [
    item.variantLabel !== 'Único'
      ? (item.optionName ? `${item.optionName}: ${item.variantLabel}` : item.variantLabel)
      : null,
    `Cant. ${item.quantity}`,
    item.unitPrice !== null && item.quantity > 1 ? `${cop(item.unitPrice)} c/u` : null,
  ].filter(Boolean).join(' · ');

  const title = (
    <span className="inline-flex items-start gap-1 font-semibold leading-snug text-ink">
      <span className="line-clamp-2">{item.productName}</span>
      {linkProducts && item.productSlug ? (
        <IconArrowUpRight size={16} className="mt-0.5 shrink-0 text-muted" aria-hidden />
      ) : null}
    </span>
  );

  return (
    <div className="flex flex-1 flex-col px-1 pt-2.5 pb-1">
      {linkProducts && item.productSlug ? (
        <Link href={`/producto/${item.productSlug}`} onClick={onNavigate} className="block text-base hover:text-brand hover:underline">
          {title}
        </Link>
      ) : (
        <p className="text-base">{title}</p>
      )}
      <p className="tnum mt-0.5 text-sm leading-snug text-muted">{details}</p>
      {item.description ? (
        <p className="mt-1 line-clamp-2 text-sm leading-snug text-muted">{item.description}</p>
      ) : null}
      {showPrice ? (
        <p className="tnum mt-auto pt-2 text-base font-semibold text-ink">
          {lineTotal !== null ? cop(lineTotal) : 'Por consultar'}
        </p>
      ) : null}
    </div>
  );
}

/** Tarjeta vertical (imagen arriba + detalles abajo) compartida entre `/soporte` y `/panel/soporte`. */
export function OrderMessageCard({
  order,
  linkProducts = false,
  onNavigate,
}: {
  order: SupportOrder;
  linkProducts?: boolean;
  onNavigate?: () => void;
}) {
  const status = ORDER_STATUS_META[order.status];
  const single = order.items.length === 1;

  if (single) {
    const item = order.items[0]!;
    const lineTotal = item.unitPrice !== null ? item.unitPrice * item.quantity : null;
    return (
      <article className="w-full max-w-[18.5rem] overflow-hidden rounded-2xl border border-line bg-sheet p-2.5 text-left shadow-button">
        <ProductThumb item={item} size="hero" />
        <ItemDetails item={item} linkProducts={linkProducts} onNavigate={onNavigate} showPrice={false} />
        <div className="tnum mt-2 flex items-center justify-between gap-2 border-t border-line px-1 pt-2 pb-0.5">
          <div className="min-w-0">
            <p className="text-base font-semibold leading-tight text-ink">
              {lineTotal !== null ? cop(lineTotal) : 'Por consultar'}
            </p>
            <p className="text-sm text-muted">Ref. {order.code}</p>
          </div>
          <span className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-sm font-medium ${status.tone}`}>
            {status.label}
          </span>
        </div>
      </article>
    );
  }

  return (
    <article className="w-full max-w-[27rem] overflow-hidden rounded-2xl border border-line bg-sheet p-2.5 text-left shadow-button">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {order.items.map((item) => (
          <div key={item.id} className="flex min-w-0 flex-col">
            <ProductThumb item={item} size="hero" />
            <ItemDetails item={item} linkProducts={linkProducts} onNavigate={onNavigate} showPrice />
          </div>
        ))}
      </div>
      <div className="tnum mt-2.5 flex items-center justify-between gap-3 border-t border-line px-1 pt-2.5 pb-0.5">
        <div className="flex items-center gap-2">
          <span className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-sm font-medium ${status.tone}`}>
            {status.label}
          </span>
          <span className="text-sm text-muted">Ref. {order.code}</span>
        </div>
        <span className="text-base font-semibold text-ink">
          {order.total > 0 ? cop(order.total) : 'Por consultar'}
        </span>
      </div>
    </article>
  );
}
