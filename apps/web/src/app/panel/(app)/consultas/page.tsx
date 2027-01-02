'use client';
import type { Top } from '@athenea/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Ranking } from '@/components/ranking';
import { Button, Empty, Failed, Frame, PageHeader, Pagination, Search, SkeletonRows, Tabs, cx } from '@/components/ui';
import { api, query } from '@/lib/api';
import { cop, dateTime, pastDay, timeOfDay } from '@/lib/format';
import { INCOMING, useUrlState } from '@/lib/hooks';
import { ORDER_STATUS_META } from '@/lib/support';
import type { Counted, Order, Period } from '@/lib/types';

const PAGE_SIZE = 25;
const PERIODS = [['', 'Todas'], ['TODAY', 'Hoy'], ['WEEK', '7 días'], ['MONTH', '30 días']] as const;
const WHEN: Record<string, string> = { '': 'Desde el comienzo', TODAY: 'Hoy', WEEK: 'Últimos 7 días', MONTH: 'Últimos 30 días' };

/** Un registro para saber qué preguntan. Atender y vender se hace en el chat: aquí no hay nada que marcar. */
export default function Orders() {
  const [params, set] = useUrlState();
  const period = params.get('periodo') ?? '', q = params.get('q') ?? '', page = Number(params.get('page')) || 1;
  const url = `/admin/orders${query({ period, q, page, pageSize: PAGE_SIZE })}`;
  const { data, error, isPending, isPlaceholderData, refetch } = useQuery({ queryKey: ['orders', url], queryFn: () => api<Counted<Order, Period | 'ALL'>>(url), placeholderData: keepPreviousData, refetchInterval: INCOMING });
  const { data: top, isPlaceholderData: before } = useQuery({ queryKey: ['orders', 'top', period], queryFn: () => api<Top[]>(`/admin/orders/top${query({ period })}`), placeholderData: keepPreviousData, refetchInterval: 60_000 });
  const days = [...Map.groupBy(data?.items ?? [], (o) => pastDay(o.createdAt))];
  return (
    <>
      <PageHeader title="Consultas" description="Lo que preguntan desde la página. Cada mensaje llega al chat con un código: búscalo aquí para ver qué producto y qué precio vio esa persona." />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1fr)_17rem]">
        <Frame>
          <Tabs value={period} onChange={(periodo) => set({ periodo })} items={PERIODS.map(([value, label]) => ({ value, label, count: data?.counts[value || 'ALL'] }))} />
          <div className="border-b border-line p-3"><Search value={q} onSearch={(v) => set({ q: v })} placeholder="Buscar por código o producto" className="max-w-md" /></div>
          {error ? <Failed error={error} retry={() => void refetch()} /> : isPending ? <SkeletonRows /> : days.length ? (
            <div className={cx('transition-opacity duration-150', isPlaceholderData && 'opacity-60')}>
              {days.map(([day, orders]) => (
                <section key={day} aria-label={day} className="border-line not-first:border-t">
                  <h2 className="border-b border-line bg-wash px-4 py-2 text-xs font-medium text-muted">{day}</h2>
                  <ul className="divide-y divide-line">{orders.map((o) => <Row key={o.id} order={o} />)}</ul>
                </section>
              ))}
            </div>
          ) : q || period ? <Empty title="Ninguna consulta coincide" action={<Button onClick={() => set({ q: '', periodo: '' })}>Ver todas</Button>}>{q ? 'Revisa que el código esté completo, o busca en otras fechas.' : 'No hubo consultas en estos días.'}</Empty>
            : <Empty title="Aún no hay consultas">Aparecerán aquí en cuanto alguien pregunte por un producto desde la página.</Empty>}
          {data ? <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPage={(p) => set({ page: p })} /> : null}
        </Frame>
        {top?.length ? (
          <aside aria-labelledby="mas-consultado" className={cx('transition-opacity duration-150', before && 'opacity-60')}>
            <h2 id="mas-consultado" className="text-base">Lo más consultado</h2><p className="mb-2 text-muted">{WHEN[period]}</p>
            <Ranking items={top} href={(name) => `/panel/consultas${query({ periodo: period, q: name })}`} />
          </aside>
        ) : null}
      </div>
    </>
  );
}

const Row = ({ order }: { order: Order }) => (
  <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 px-4 py-3 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto]">
    <time dateTime={order.createdAt} title={dateTime(order.createdAt)} className="tnum text-muted max-sm:order-last max-sm:col-span-2 max-sm:text-xs">{timeOfDay(order.createdAt)}<span className="sm:hidden">, código {order.code}</span></time>
    <ul className="min-w-0 space-y-1.5">
      {order.items.map((i) => (
        <li key={i.id}><span className="block font-medium text-ink [overflow-wrap:anywhere]">{i.productName}</span>
          <span className="tnum block text-xs text-muted">{[i.variantLabel === 'Único' ? '' : i.variantLabel, i.quantity > 1 ? `${i.quantity} unidades` : ''].filter(Boolean).join(', ')}</span>
          {i.source ? <span title="Solo se ve en el panel" className="block text-xs text-ink [overflow-wrap:anywhere]">{i.source}</span> : null}</li>
      ))}
    </ul>
    <div className="text-right">
      <span className="tnum block text-ink">{order.total ? cop(order.total) : <span className="text-muted">Sin precio</span>}</span>
      <span className="tnum block text-xs tracking-wide text-muted max-sm:hidden">{order.code}</span>
      {order.status ? <span className={cx('mt-1 inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium', ORDER_STATUS_META[order.status].tone)}>{ORDER_STATUS_META[order.status].label}</span> : null}
      {order.document ? <Link href={`/panel/soporte${query({ q: order.document })}`} className="tnum mt-1 block text-xs text-brand hover:underline">CC {order.document}</Link> : null}
    </div>
  </li>
);
