'use client';
import type { OrderStatus, SupportOrder, SupportOrderItem } from '@athenea/contracts';
import { IconPackage } from '@tabler/icons-react';
import Link from 'next/link';
import { cop } from '@/lib/format';
import { small } from '@/lib/picture';
import { ORDER_STATUS_META } from '@/lib/support';

export const StatusPill = ({ status }: { status: OrderStatus }) => <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-sm font-medium whitespace-nowrap ${ORDER_STATUS_META[status].tone}`}>{ORDER_STATUS_META[status].label}</span>;

export const ProductThumb = ({ item, width, className }: { item?: Pick<SupportOrderItem, 'imageUrl'>; width: number; className: string }) => (
  <span className={`grid shrink-0 place-items-center overflow-hidden bg-ink/6 text-muted ${className}`}>
    {item?.imageUrl ? <img src={small(item.imageUrl, width)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="size-full object-cover" /> : <IconPackage size={24} aria-hidden />}
  </span>
);

/** «Color: negro · 2 unidades»: solo lo que no se sabe ya. */
export const itemDetail = ({ variantLabel, optionName, quantity }: SupportOrderItem) => [variantLabel === 'Único' ? '' : optionName ? `${optionName}: ${variantLabel}` : variantLabel, quantity > 1 ? `${quantity} unidades` : ''].filter(Boolean).join(' · ');
export const orderTotal = ({ total }: Pick<SupportOrder, 'total'>) => (total > 0 ? cop(total) : 'Por consultar');

/** El pedido dentro de la conversación. Con un producto, su foto en grande; con varios, uno debajo de otro. */
export function OrderMessageCard({ order, linked = false, onNavigate }: { order: SupportOrder; linked?: boolean; onNavigate?: () => void }) {
  const one = order.items.length === 1;
  const name = (item: SupportOrderItem) => (linked && item.productSlug ? <Link href={`/producto/${item.productSlug}`} onClick={onNavigate} className="line-clamp-2 hover:underline">{item.productName}</Link> : <span className="line-clamp-2">{item.productName}</span>);
  return (
    <article aria-label={`Pedido ${order.code}`} className="w-72 max-w-full overflow-hidden rounded-2xl border border-line bg-sheet text-left text-base">
      {one ? <ProductThumb item={order.items[0]} width={640} className="aspect-4/3 w-full" /> : null}
      <ul className={one ? 'px-4 pt-3' : 'divide-y divide-line px-4'}>
        {order.items.map((item) => (
          <li key={item.id} className={one ? '' : 'flex items-center gap-3 py-3'}>
            {one ? null : <ProductThumb item={item} width={160} className="size-12 rounded-xl" />}
            <div className="min-w-0 flex-1"><p className="leading-snug font-medium text-ink">{name(item)}</p>{itemDetail(item) ? <p className="text-sm text-muted">{itemDetail(item)}</p> : null}</div>
          </li>
        ))}
      </ul>
      <div className={`flex items-end justify-between gap-3 px-4 pt-2 pb-3.5 ${one ? '' : 'border-t border-line pt-3'}`}>
        <p className="tnum font-medium text-ink">{orderTotal(order)}<span className="block text-sm font-normal text-muted">{order.code}</span></p>
        <StatusPill status={order.status} />
      </div>
    </article>
  );
}
