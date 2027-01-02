'use client';
import { ORDER_STATUSES, type OrderStatus, type SupportMessage, type SupportThreadDetail, type SupportThreadRow } from '@athenea/contracts';
import { IconAlertTriangle, IconArrowLeft, IconKey, IconPackage } from '@tabler/icons-react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { api, query } from '@/lib/api';
import { ago, count, dateTime, plural } from '@/lib/format';
import { INCOMING, useSave, useUrlState } from '@/lib/hooks';
import { mergeMessages, ORDER_STATUS_META } from '@/lib/support';
import type { Counted } from '@/lib/types';
import { phone } from './people';
import { Picker } from './picker';
import { Licenses } from './support-licenses';
import { Composer, uploadSupportFile } from './support-media';
import { itemDetail, orderTotal, ProductThumb, StatusPill } from './support-order-card';
import { Conversation, useOutbox } from './support-thread';
import { Button, Empty, Failed, Field, Frame, Input, Pagination, Search, SkeletonRows, Tabs, cx } from './ui';

type Bucket = 'pending' | 'active' | 'resolved' | 'all';
type Order = SupportThreadDetail['orders'][number];
const PAGE_SIZE = 25, LOOK = 'bg-brand text-sheet';
const BUCKETS: [Bucket, string][] = [['pending', 'Por responder'], ['active', 'En curso'], ['resolved', 'Resueltas'], ['all', 'Todas']];
const NOTHING: Record<Bucket, [string, string]> = {
  pending: ['Todo respondido', 'Lo que escriban en el chat de la página aparece aquí.'], active: ['Nada en curso', 'Aquí quedan las que ya respondiste y siguen abiertas.'],
  resolved: ['Ninguna resuelta', 'Al resolver una conversación, pasa para acá.'], all: ['Todavía no hay conversaciones', 'Lo que escriban en el chat de la página aparece aquí.'],
};
const STATUSES = ORDER_STATUSES.map((value) => ({ value, label: ORDER_STATUS_META[value].label }));
const FRESH = ['support', 'dashboard'];

function OrderEditor({ order }: { order: Order }) {
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [note, setNote] = useState(order.statusNote ?? '');
  // Otra persona del equipo pudo cambiarlo mientras tanto
  useEffect(() => { setStatus(order.status); setNote(order.statusNote ?? ''); }, [order.status, order.statusNote]);
  const save = useSave((body: { status: OrderStatus; note: string | null }) => api(`/admin/support/orders/${order.id}/status`, { method: 'PATCH', body }), { done: `Pedido ${order.code} actualizado`, refresh: FRESH });
  const dirty = status !== order.status || note.trim() !== (order.statusNote ?? '');
  return (
    <li className="py-5">
      <div className="flex items-center justify-between gap-3"><p className="text-muted"><span className="font-medium text-ink select-all">{order.code}</span> · {dateTime(order.createdAt)}</p><StatusPill status={order.status} /></div>
      <ul className="mt-3 space-y-3">
        {order.items.map((item) => (
          <li key={item.id} className="flex items-center gap-3">
            <ProductThumb item={item} width={160} className="size-11 rounded-lg" />
            <div className="min-w-0 flex-1"><p className="line-clamp-2 font-medium text-ink">{item.productName}</p><p className="text-muted">{[itemDetail(item), item.source].filter(Boolean).join(' · ')}</p></div>
          </li>
        ))}
      </ul>
      <p className="tnum mt-3 font-medium text-ink">{orderTotal(order)}</p>
      <form onSubmit={(e) => { e.preventDefault(); if (dirty) save.mutate({ status, note: note.trim() || null }); }} className="mt-4 grid items-end gap-3 sm:grid-cols-[11rem_minmax(0,1fr)_auto]">
        <Field label="Estado">{(props) => <Picker {...props} label="Estado" value={status} options={STATUSES} onChange={(v) => setStatus(v as OrderStatus)} />}</Field>
        <Field label="Nota para la persona">{(props) => <Input {...props} value={note} maxLength={500} placeholder="Opcional" onChange={(e) => setNote(e.target.value)} />}</Field>
        <Button type="submit" variant="primary" disabled={!dirty} loading={save.isPending}>Guardar</Button>
      </form>
    </li>
  );
}

function Orders({ id, orders, canLink }: { id: string; orders: Order[]; canLink: boolean }) {
  const [code, setCode] = useState('');
  const link = useSave((value: string) => api(`/admin/support/${id}/orders/link`, { method: 'POST', body: { code: value } }), { done: 'Pedido agregado', refresh: FRESH, onSuccess: () => setCode('') });
  const submit = (e: FormEvent) => { e.preventDefault(); if (code.trim().length >= 4) link.mutate(code.trim().toUpperCase()); };
  return (
    <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
      <div className="mx-auto max-w-2xl px-5 py-3">
        {orders.length ? <ul className="divide-y divide-line">{orders.map((order) => <OrderEditor key={order.id} order={order} />)}</ul> : <Empty title="Sin pedidos">Cuando pida algo en la página, aparece aquí.</Empty>}
        {canLink ? (
          <form onSubmit={submit} className="flex items-end gap-2 border-t border-line py-5">
            <Field label="Agregar un pedido que hizo sin entrar" className="flex-1">{(props) => <Input {...props} value={code} maxLength={20} placeholder="Código del pedido" className="uppercase placeholder:normal-case" onChange={(e) => setCode(e.target.value)} />}</Field>
            <Button type="submit" disabled={code.trim().length < 4} loading={link.isPending}>Agregar</Button>
          </form>
        ) : null}
      </div>
    </div>
  );
}

/** Lo que se dejó a medio escribir en cada conversación. */
const drafts = new Map<string, string>();

function Thread({ id, onBack }: { id: string; onBack: () => void }) {
  const client = useQueryClient();
  const [draft, setDraft] = useState(() => drafts.get(id) ?? '');
  const [showing, setShowing] = useState<'chat' | 'orders' | 'licenses'>('chat');
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [more, setMore] = useState<boolean>();
  const [older, setOlder] = useState(false);
  const { data, error, isPending, refetch } = useQuery({ queryKey: ['support', 'detail', id], queryFn: () => api<SupportThreadDetail>(`/admin/support/${id}`), refetchInterval: INCOMING });
  const refresh = () => Promise.all(FRESH.map((key) => client.invalidateQueries({ queryKey: [key] })));

  // Cada vez llegan solo los últimos: se suman a los que ya se habían visto
  useEffect(() => { if (data) { setMessages((known) => mergeMessages(known, data.messages)); setMore((was) => was ?? data.hasMore); } }, [data]);
  // Al abrirla deja de estar sin leer: la lista y el menú se enteran
  const version = data?.thread.version;
  useEffect(() => { if (version !== undefined) for (const queryKey of [['support', 'list'], ['dashboard']]) void client.invalidateQueries({ queryKey }); }, [client, version]);

  const outbox = useOutbox(async (text, file) => { await (file ? uploadSupportFile(`/admin/support/${id}/upload`, file, text) : api(`/admin/support/${id}/reply`, { method: 'POST', body: { text } })); await refresh(); });
  const close = useSave((status: 'RESOLVED' | 'IN_PROGRESS') => api(`/admin/support/${id}/status`, { method: 'PATCH', body: { status } }), { refresh: FRESH, onSuccess: (_, status) => { toast.success(status === 'RESOLVED' ? 'Conversación resuelta' : 'Conversación abierta otra vez'); } });
  const write = (text: string) => { setDraft(text); if (text) drafts.set(id, text); else drafts.delete(id); };
  const before = async () => {
    setOlder(true);
    try { const page = await api<SupportThreadDetail>(`/admin/support/${id}${query({ before: messages[0]?.id })}`); setMessages((known) => mergeMessages(known, page.messages)); setMore(page.hasMore); }
    catch (cause) { toast.error((cause as Error).message); }
    setOlder(false);
  };

  if (error && !data) return <Frame className="h-full"><Failed error={error} retry={() => void refetch()} /></Frame>;
  if (isPending || !data) return <Frame className="h-full"><SkeletonRows rows={4} /></Frame>;
  const { thread, applicant, orders, licenses } = data, toggle = (view: 'orders' | 'licenses') => setShowing(showing === view ? 'chat' : view), active = licenses.filter((l) => l.status === 'ACTIVE').length;
  const resolved = thread.status === 'RESOLVED', number = applicant?.phone ?? thread.phone;
  return (
    <Frame className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-2 border-b max-sm:flex-wrap border-line py-3 pr-3 pl-5 max-lg:pl-2">
        <Button variant="ghost" size="icon" aria-label="Volver a la lista" onClick={onBack} className="lg:hidden"><IconArrowLeft size={20} /></Button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base">{thread.displayName}</h2>
          <p className="tnum truncate text-muted">{number ? <><span className="select-all">{phone(number)}</span> · </> : null}cédula <span className="select-all">{count(Number(thread.document))}</span></p>
        </div>
        <div className="flex items-center gap-1 max-sm:order-last max-sm:w-full">
          <Button variant={showing === 'orders' ? 'primary' : 'ghost'} aria-pressed={showing === 'orders'} onClick={() => toggle('orders')}><IconPackage size={18} aria-hidden />Pedidos <span className="tnum">{orders.length}</span></Button>
          <Button variant={showing === 'licenses' ? 'primary' : 'ghost'} aria-pressed={showing === 'licenses'} onClick={() => toggle('licenses')}><IconKey size={18} aria-hidden />Licencias <span className="tnum">{active}</span></Button>
        </div>
        <Button loading={close.isPending} onClick={() => close.mutate(resolved ? 'IN_PROGRESS' : 'RESOLVED')}>{resolved ? 'Reabrir' : 'Resolver'}</Button>
      </header>
      {thread.registered ? null : <p className="flex items-center gap-2 bg-warn-wash px-5 py-2.5 text-warn"><IconAlertTriangle size={16} aria-hidden className="shrink-0" />No se ha registrado: nadie ha comprobado que esa cédula sea suya.</p>}
      <div className={cx('flex min-h-0 flex-1 flex-col', showing !== 'chat' && 'hidden')}>
        <Conversation side="ADMIN" look={LOOK} messages={messages} orders={orders} sending={outbox.sending} onRetry={outbox.retry} onDrop={outbox.drop} onOlder={more ? () => void before() : undefined} older={older} empty={<p className="text-center text-muted">Sin mensajes todavía.</p>} />
        <div className="px-4 pt-1 pb-4"><Composer draft={draft} onDraft={write} onSend={outbox.add} label="Respuesta" placeholder="Escribe la respuesta" look={`${LOOK} hover:opacity-90`} /></div>
      </div>
      {showing === 'orders' ? <Orders id={id} orders={orders} canLink={thread.registered} /> : showing === 'licenses' ? <Licenses id={id} licenses={licenses} canAdd={thread.registered} /> : null}
    </Frame>
  );
}

const Row = ({ row, open, onOpen }: { row: SupportThreadRow; open: boolean; onOpen: () => void }) => {
  const waits = row.unreadAdmin > 0 && !open;
  return (
    <li>
      <button type="button" aria-current={open || undefined} onClick={onOpen} className={cx('block w-full px-4 py-3 text-left transition-colors duration-150 -outline-offset-2', open ? 'bg-brand-wash' : 'hover:bg-wash')}>
        <span className="flex items-baseline justify-between gap-3"><span className={cx('truncate text-base text-ink', waits ? 'font-semibold' : 'font-medium')}>{row.displayName}</span><span className="shrink-0 text-xs text-muted">{ago(row.lastMessageAt)}</span></span>
        <span className="mt-0.5 flex items-center justify-between gap-3">
          <span className={cx('truncate', waits ? 'text-ink' : 'text-muted')}>{row.lastSender === 'ADMIN' ? 'Tú: ' : ''}{row.lastMessage}</span>
          {waits ? <span className="tnum grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-brand px-1.5 text-xs font-semibold text-sheet">{row.unreadAdmin}<span className="sr-only"> sin leer</span></span> : null}
        </span>
      </button>
    </li>
  );
};

export function SupportAdmin() {
  const [params, set] = useUrlState();
  const bucket = (params.get('estado') || 'pending') as Bucket, q = params.get('q') ?? '', page = Number(params.get('page')) || 1, open = params.get('hilo') ?? '';
  const url = `/admin/support${query({ bucket, q, page, pageSize: PAGE_SIZE })}`;
  const { data, error, isPending, isPlaceholderData, refetch } = useQuery({ queryKey: ['support', 'list', url], queryFn: () => api<Counted<SupportThreadRow, Bucket>>(url), placeholderData: keepPreviousData, refetchInterval: INCOMING });
  const [title, hint] = q ? ['Sin coincidencias', 'Prueba con otra cédula, otro nombre u otro código.'] : NOTHING[bucket];
  const waiting = data?.counts.pending ?? 0;

  return (
    <>
      <h1 className="sr-only">Soporte</h1>
      <div data-support-page className="grid h-[calc(100dvh-7rem)] min-h-96 grid-cols-1 gap-5 lg:h-[calc(100dvh-4.875rem)] lg:grid-cols-[24rem_minmax(0,1fr)]">
        <Frame className={cx('flex min-h-0 flex-col', open && 'max-lg:hidden')}>
          <Tabs value={bucket} onChange={(estado) => set({ estado, page: '', hilo: '' })} items={BUCKETS.map(([value, label]) => ({ value, label, count: value === 'pending' ? data?.counts.pending : undefined }))} />
          <div className="border-b border-line p-3"><Search value={q} onSearch={(text) => set({ q: text, page: '' })} placeholder="Nombre, cédula o código" /></div>
          <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
            {error ? <Failed error={error} retry={() => void refetch()} /> : isPending ? <SkeletonRows /> : data.items.length
              ? <ul className={cx('divide-y divide-line transition-opacity duration-150', isPlaceholderData && 'opacity-60')}>{data.items.map((row) => <Row key={row.id} row={row} open={row.id === open} onOpen={() => set({ hilo: row.id })} />)}</ul>
              : <Empty title={title}>{hint}</Empty>}
          </div>
          {data && data.total > PAGE_SIZE ? <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPage={(p) => set({ page: p })} /> : null}
        </Frame>
        <div className={cx('min-h-0 min-w-0', !open && 'max-lg:hidden')}>
          {open ? <Thread key={open} id={open} onBack={() => set({ hilo: '' })} /> : <Frame className="grid h-full place-items-center"><Empty title={waiting ? plural(waiting, 'persona espera respuesta', 'personas esperan respuesta') : 'Nadie está esperando'}>{waiting ? 'Elige una conversación de la lista.' : 'Elige una conversación para ver lo que se habló.'}</Empty></Frame>}
        </div>
      </div>
    </>
  );
}
