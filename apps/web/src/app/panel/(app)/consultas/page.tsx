'use client';
import { IconBrandWhatsapp, IconChevronDown } from '@tabler/icons-react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ORDER_STATUS, orderSummary } from '@/components/labels';
import { Badge, Button, Empty, Failed, Frame, PageHeader, Pagination, Search, SkeletonRows, Tabs, buttonClass, cx } from '@/components/ui';
import { api, query } from '@/lib/api';
import { ago, cop, dateTime } from '@/lib/format';
import { useSave, useUrlState } from '@/lib/hooks';
import type { Counted, OStatus, Order } from '@/lib/types';

const PAGE_SIZE = 25;
const NEXT: Partial<Record<OStatus, { to: OStatus; label: string }>> = { NEW: { to: 'IN_PROGRESS', label: 'Atender' }, IN_PROGRESS: { to: 'COMPLETED', label: 'Marcar vendida' } };
const STATUSES = Object.keys(ORDER_STATUS) as OStatus[];

export default function Orders() {
  const [params, set] = useUrlState();
  const status = params.get('estado') ?? '';
  const q = params.get('q') ?? '';
  const page = Number(params.get('page')) || 1;
  const url = `/admin/orders${query({ status, q, page, pageSize: PAGE_SIZE })}`;
  const { data, error, isPending, isPlaceholderData, refetch } = useQuery({ queryKey: ['orders', url], queryFn: () => api<Counted<Order, OStatus>>(url), placeholderData: keepPreviousData, refetchInterval: 30_000 });
  const [open, setOpen] = useState<string>();
  const change = useSave(({ id, to }: { id: string; to: OStatus }) => api(`/admin/orders/${id}`, { method: 'PATCH', body: { status: to } }), { refresh: ['orders', 'dashboard'], done: 'Estado actualizado' });
  const counts = data?.counts;
  return (
    <>
      <PageHeader title="Consultas" description="Cada vez que alguien pregunta por WhatsApp desde la página. El código llega en el mensaje: búscalo aquí para saber qué le interesa." />
      <Frame>
        <Tabs value={status} onChange={(estado) => set({ estado })} items={[{ value: '', label: 'Todas', count: counts && Object.values(counts).reduce((a, b) => a + b, 0) }, ...STATUSES.map((s) => ({ value: s, label: { NEW: 'Nuevas', IN_PROGRESS: 'En conversación', COMPLETED: 'Vendidas', CANCELLED: 'No se dieron' }[s], count: counts?.[s] }))]} />
        <div className="border-b border-line p-3"><Search value={q} onSearch={(v) => set({ q: v })} placeholder="Buscar por código, nombre o producto" className="max-w-md" /></div>
        {error ? <Failed error={error} retry={() => void refetch()} /> : isPending ? <SkeletonRows /> : data.items.length ? (
          <ul className={cx('divide-y divide-line transition-opacity duration-150', isPlaceholderData && 'opacity-60')}>
            {data.items.map((o) => {
              const next = NEXT[o.status];
              const expanded = open === o.id;
              const busy = change.isPending && change.variables.id === o.id;
              return (
                <li key={o.id}>
                  <div className={cx('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_7rem_7.5rem_8.5rem_8.5rem]', expanded && 'bg-wash')}>
                    <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? undefined : o.id)} className="flex min-w-0 items-center gap-2.5 rounded text-left">
                      <IconChevronDown size={16} className={cx('shrink-0 text-muted transition-transform duration-150', !expanded && '-rotate-90')} aria-hidden />
                      <span className="min-w-0"><span className="block truncate font-medium text-ink">{orderSummary(o)}</span><span className="block truncate text-xs text-muted"><span className="tnum tracking-wide">{o.code}</span>{o.customerName ? `, ${o.customerName}` : ''}</span></span>
                    </button>
                    <span className="tnum text-right text-ink md:text-left">{o.total ? cop(o.total) : <span className="text-muted">Consultar</span>}</span>
                    <time dateTime={o.createdAt} title={dateTime(o.createdAt)} className="text-muted max-md:hidden">{ago(o.createdAt)}</time>
                    <span className="max-md:pl-6.5"><Badge tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status].label}</Badge></span>
                    <span className="flex justify-end">{next ? <Button size="sm" variant={o.status === 'NEW' ? 'primary' : 'secondary'} loading={busy} onClick={() => change.mutate({ id: o.id, to: next.to })}>{next.label}</Button> : null}</span>
                  </div>
                  {expanded ? (
                    <div className="grid gap-5 border-t border-line bg-wash px-4 py-4 md:grid-cols-[minmax(0,1fr)_15rem] md:pl-10.5">
                      <div>
                        <ul className="divide-y divide-line">{o.items.map((i) => <li key={i.id} className="flex justify-between gap-4 py-1.5"><span>{i.quantity} x {i.productName} <span className="text-muted">{i.variantLabel === 'Único' ? '' : i.variantLabel}</span></span><span className="tnum whitespace-nowrap text-ink">{i.unitPrice === null ? 'Por consultar' : cop(i.unitPrice * i.quantity)}</span></li>)}</ul>
                        {o.note ? <p className="mt-3 [overflow-wrap:anywhere]"><span className="text-muted">Nota: </span>{o.note}</p> : null}
                        <p className="mt-3 text-xs text-muted">Recibida el {dateTime(o.createdAt)}</p>
                      </div>
                      <div>
                        <p className="mb-2 text-muted">¿Cómo va?</p>
                        <div className="flex flex-wrap gap-1.5">{STATUSES.map((s) => <Button key={s} size="sm" aria-pressed={s === o.status} disabled={busy} className={s === o.status ? 'border-brand! text-brand!' : undefined} onClick={() => { if (s !== o.status) change.mutate({ id: o.id, to: s }); }}>{ORDER_STATUS[s].label}</Button>)}</div>
                        {o.customerPhone ? <a href={`https://wa.me/${o.customerPhone}`} target="_blank" rel="noreferrer" className={cx(buttonClass({ size: 'sm' }), 'mt-3')}><IconBrandWhatsapp size={16} />Abrir chat</a> : null}
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : q || status ? <Empty title="Ninguna consulta coincide" action={<Button onClick={() => set({ q: '', estado: '' })}>Quitar filtros</Button>}>Revisa que el código esté completo.</Empty> : <Empty title="Aún no hay consultas">Aparecerán aquí en cuanto alguien pregunte por un producto desde la página.</Empty>}
        {data ? <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPage={(p) => set({ page: p })} /> : null}
      </Frame>
    </>
  );
}
