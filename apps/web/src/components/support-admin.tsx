'use client';
import { ORDER_STATUSES, SUPPORT_STATUSES, type OrderStatus, type SupportMessage, type SupportStatus, type SupportThreadDetail, type SupportThreadRow } from '@athenea/contracts';
import { IconArrowLeft, IconLink, IconMessageCircle, IconPackage, IconSend } from '@tabler/icons-react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fragment, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { toast } from 'sonner';
import { api, query } from '@/lib/api';
import { ago, cop, dateTime, pastDay, timeOfDay } from '@/lib/format';
import { INCOMING, useUrlState } from '@/lib/hooks';
import { cleanSystemText, ORDER_STATUS_META, sameTurn, startsNewDay, SUPPORT_STATUS_META } from '@/lib/support';
import type { Counted } from '@/lib/types';
import { AttachmentList, MediaButtons, StagedAttachment, uploadSupportFile, useVoiceRecorder, validatePickedFile } from './support-media';
import { Button, Empty, Failed, Frame, Pagination, Search, SkeletonRows, Tabs, cx } from './ui';

type Bucket = 'pending' | 'active' | 'resolved' | 'all';
const PAGE_SIZE = 25;
const BUCKETS: [Bucket, string][] = [['pending', 'Pendientes'], ['active', 'Activos'], ['resolved', 'Resueltos'], ['all', 'Todos']];

function OrderCard({
  order,
  onUpdated,
}: {
  order: SupportThreadDetail['orders'][number];
  onUpdated: () => void;
}) {
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [note, setNote] = useState(order.statusNote ?? '');
  useEffect(() => {
    setStatus(order.status);
    setNote(order.statusNote ?? '');
  }, [order.id, order.status, order.statusNote]);

  const dirty = status !== order.status || note.trim() !== (order.statusNote ?? '');
  const update = useMutation({
    mutationFn: () => api(`/admin/support/orders/${order.id}/status`, {
      method: 'PATCH',
      body: { status, note: note.trim() || null },
    }),
    onSuccess: () => {
      toast.success(`Pedido ${order.code} actualizado y notificado al usuario`);
      onUpdated();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const meta = ORDER_STATUS_META[order.status];
  return (
    <li className="rounded-2xl bg-wash p-5 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="tnum text-base font-semibold text-ink select-all">{order.code}</span>
          <p className="tnum mt-0.5 text-xs text-muted">
            {order.total > 0 ? cop(order.total) : 'Sin precio'} · {dateTime(order.createdAt)}
          </p>
        </div>
        <span className={cx('inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium', meta.tone)}>{meta.label}</span>
      </div>

      <ul className="mt-3 space-y-1.5 text-sm text-text">
        {order.items.map((item) => (
          <li key={item.id} className="leading-snug">
            <span className="font-medium text-ink">{item.quantity} × {item.productName}</span>
            {item.variantLabel !== 'Único' ? ` (${item.variantLabel})` : ''}
            {item.source ? <span className="block text-xs text-muted">{item.source}</span> : null}
          </li>
        ))}
      </ul>

      <div className="mt-4 grid gap-3 sm:grid-cols-[11rem_minmax(0,1fr)]">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">Estado del pedido</span>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as OrderStatus)}
            className="h-9 w-full rounded-lg border border-line-strong bg-sheet px-2.5 text-sm text-ink outline-none focus:border-brand"
          >
            {ORDER_STATUSES.map((s) => <option key={s} value={s}>{ORDER_STATUS_META[s].label}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">Nota para el usuario</span>
          <input
            type="text"
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ej: cuenta activada, pendiente comprobante…"
            className="h-9 w-full rounded-lg border border-line-strong bg-sheet px-3 text-sm text-ink outline-none focus:border-brand"
          />
        </label>
      </div>
      <div className="mt-3 flex justify-end">
        <Button
          variant="primary"
          size="sm"
          disabled={!dirty || update.isPending}
          loading={update.isPending}
          onClick={() => update.mutate()}
        >
          Actualizar y avisar
        </Button>
      </div>
    </li>
  );
}

function AdminMessageRow({ message, grouped }: { message: SupportMessage; grouped: boolean }) {
  if (message.sender === 'SYSTEM') {
    const meta = message.meta.status ? ORDER_STATUS_META[message.meta.status] : null;
    const body = cleanSystemText(message);
    return (
      <div className="mx-auto w-full max-w-lg rounded-2xl bg-wash px-4 py-3 text-sm text-text">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="tnum font-medium text-ink">
            {message.meta.orderCode ? `Pedido ${message.meta.orderCode}` : 'Actualización del sistema'}
          </span>
          <div className="flex items-center gap-2">
            {meta ? <span className={cx('rounded-full border px-2 py-0.5 text-xs font-medium', meta.tone)}>{meta.label}</span> : null}
            <time dateTime={message.at} className="text-xs text-muted">{timeOfDay(message.at)}</time>
          </div>
        </div>
        {body ? <p className="mt-1 whitespace-pre-line leading-relaxed">{body}</p> : null}
      </div>
    );
  }

  const fromTeam = message.sender === 'ADMIN' || message.sender === 'BOT';
  const label = message.sender === 'ADMIN' ? (message.authorName || 'Equipo') : message.sender === 'BOT' ? 'Respuesta automática' : 'Usuario';
  return (
    <div className={cx('flex flex-col', fromTeam ? 'items-end' : 'items-start', grouped && '-mt-2.5')}>
      {!grouped ? (
        <div className={cx('mb-1 flex items-center gap-1.5 px-1 text-xs text-muted', fromTeam && 'flex-row-reverse')}>
          <span className="font-medium">{label}</span>
          <time dateTime={message.at}>{timeOfDay(message.at)}</time>
        </div>
      ) : null}
      <div
        className={cx(
          'max-w-[38rem] rounded-2xl px-4 py-2.5 text-sm leading-relaxed [overflow-wrap:anywhere]',
          message.sender === 'ADMIN'
            ? 'rounded-br-sm bg-brand text-white'
            : message.sender === 'BOT'
              ? 'rounded-br-sm bg-brand-wash text-ink'
              : 'rounded-bl-sm bg-wash text-ink',
        )}
      >
        {message.text.trim() ? <p className="whitespace-pre-line">{message.text}</p> : null}
        <AttachmentList items={message.meta.attachments} inverted={message.sender === 'ADMIN'} />
      </div>
    </div>
  );
}

function ThreadPane({ id, onBack }: { id: string; onBack: () => void }) {
  const client = useQueryClient();
  const [reply, setReply] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [linkCode, setLinkCode] = useState('');
  const [tab, setTab] = useState<'chat' | 'orders'>('chat');
  const endRef = useRef<HTMLDivElement>(null);

  const pickFile = (file: File) => {
    const err = validatePickedFile(file);
    if (err) { toast.error(err); return; }
    setAttachment(file);
  };
  const recorder = useVoiceRecorder(pickFile, (msg) => toast.error(msg));

  useEffect(() => { setTab('chat'); setAttachment(null); }, [id]);

  const detailUrl = `/admin/support/${id}`;
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['support', 'detail', id],
    queryFn: () => api<SupportThreadDetail>(detailUrl),
    refetchInterval: INCOMING,
  });

  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['support'] });
    void client.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const send = useMutation({
    mutationFn: ({ text, file }: { text: string; file: File | null }) =>
      file
        ? uploadSupportFile(`/admin/support/${id}/upload`, file, text)
        : api(`/admin/support/${id}/reply`, { method: 'POST', body: { text } }),
    onSuccess: () => {
      setReply('');
      setAttachment(null);
      refresh();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const changeStatus = useMutation({
    mutationFn: (status: SupportStatus) => api(`/admin/support/${id}/status`, { method: 'PATCH', body: { status } }),
    onSuccess: () => {
      toast.success('Estado de la conversación actualizado');
      refresh();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const linkOrder = useMutation({
    mutationFn: (code: string) => api(`/admin/support/${id}/orders/link`, { method: 'POST', body: { code } }),
    onSuccess: () => {
      setLinkCode('');
      toast.success('Pedido vinculado al documento');
      refresh();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  useEffect(() => {
    if (tab === 'chat') endRef.current?.scrollIntoView({ block: 'end' });
  }, [data?.messages.length, id, tab]);

  const submitReply = (e?: FormEvent) => {
    e?.preventDefault();
    const text = reply.trim();
    if ((!text && !attachment) || send.isPending) return;
    send.mutate({ text, file: attachment });
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submitReply();
    }
  };

  if (error) return <Frame className="p-5"><Failed error={error} retry={() => void refetch()} /></Frame>;
  if (isPending || !data) return <Frame className="p-5"><SkeletonRows /></Frame>;

  const { thread, applicant, orders, messages } = data;
  const latestOrder = orders[0];
  return (
    <Frame className="flex h-full min-h-[34rem] flex-col overflow-hidden">
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3.5">
        <Button variant="ghost" size="icon" aria-label="Volver a la lista" onClick={onBack} className="-ml-2 lg:hidden">
          <IconArrowLeft size={18} />
        </Button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-base font-semibold text-ink">{thread.displayName}</h2>
            <span className="tnum rounded-md bg-wash px-2 py-0.5 text-xs font-medium text-ink select-all">CC {thread.document}</span>
            {thread.registered ? (
              applicant?.trained
                ? <span className="rounded-full border border-ok/25 bg-ok-wash px-2 py-0.5 text-xs font-medium text-ok">Capacitado</span>
                : <span className="rounded-full border border-line bg-wash px-2 py-0.5 text-xs text-muted">Registrado</span>
            ) : (
              <span className="rounded-full border border-warn/25 bg-warn-wash px-2 py-0.5 text-xs font-medium text-warn">Sin registro</span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            {applicant?.phone ? `Tel: ${applicant.phone} · ` : ''}Último movimiento {ago(thread.lastMessageAt)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={tab === 'orders' ? 'primary' : 'secondary'}
            size="sm"
            aria-pressed={tab === 'orders'}
            onClick={() => setTab(tab === 'orders' ? 'chat' : 'orders')}
            className="tnum"
          >
            <IconPackage size={16} aria-hidden />
            Pedidos ({orders.length})
          </Button>
          <select
            aria-label="Estado de la conversación"
            value={thread.status}
            disabled={changeStatus.isPending}
            onChange={(e) => changeStatus.mutate(e.target.value as SupportStatus)}
            className="h-9 rounded-lg border border-line-strong bg-sheet px-2.5 text-sm text-ink outline-none focus:border-brand"
          >
            {SUPPORT_STATUSES.map((s) => <option key={s} value={s}>{SUPPORT_STATUS_META[s].label}</option>)}
          </select>
        </div>
      </header>

      {tab === 'chat' && latestOrder ? (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-wash/70 px-5 py-2 text-xs">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="tnum font-semibold text-ink">{latestOrder.code}</span>
            <span className={cx('rounded-full border px-2 py-0.5 font-medium', ORDER_STATUS_META[latestOrder.status].tone)}>
              {ORDER_STATUS_META[latestOrder.status].label}
            </span>
            <span className="tnum text-muted">
              {latestOrder.total > 0 ? cop(latestOrder.total) : 'Sin precio'}
              {orders.length > 1 ? ` · +${orders.length - 1} más` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setTab('orders')}
            className="font-medium text-brand hover:underline"
          >
            Gestionar pedido
          </button>
        </div>
      ) : null}

      {tab === 'chat' ? (
        <>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5 [scrollbar-width:thin]">
            {messages.map((m, i) => (
              <Fragment key={m.id}>
                {startsNewDay(messages, i) ? (
                  <p className="py-1 text-center text-xs text-muted">{pastDay(m.at)}</p>
                ) : null}
                <AdminMessageRow message={m} grouped={sameTurn(messages, i)} />
              </Fragment>
            ))}
            <div ref={endRef} />
          </div>
          <form onSubmit={submitReply} className="px-5 pt-2 pb-4">
            {attachment ? <StagedAttachment file={attachment} onClear={() => setAttachment(null)} /> : null}
            <div className="flex items-end gap-1.5 rounded-2xl border border-line-strong bg-sheet py-2 pr-2 pl-2.5 focus-within:border-brand focus-within:ring-3 focus-within:ring-brand/15">
              <MediaButtons
                disabled={send.isPending}
                recording={recorder.recording}
                seconds={recorder.seconds}
                onPick={pickFile}
                onRecordStart={() => void recorder.start()}
                onRecordFinish={recorder.finish}
                onRecordCancel={recorder.cancel}
              />
              {!recorder.recording ? (
                <>
                  <textarea
                    rows={1}
                    maxLength={2_000}
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    onKeyDown={onKey}
                    placeholder="Responder en tiempo real al usuario…"
                    aria-label="Respuesta de soporte"
                    className="max-h-28 min-h-9 flex-1 resize-none bg-transparent px-1.5 py-1.5 text-sm text-ink outline-none placeholder:text-muted"
                  />
                  <Button type="submit" variant="primary" size="sm" disabled={(!reply.trim() && !attachment) || send.isPending} loading={send.isPending} aria-label="Enviar respuesta">
                    {send.isPending ? null : <IconSend size={16} aria-hidden />}
                    Enviar
                  </Button>
                </>
              ) : <div className="flex-1" />}
            </div>
          </form>
        </>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 [scrollbar-width:thin]">
          <div className="mx-auto max-w-2xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-ink">Pedidos y compras ({orders.length})</h3>
                <p className="text-xs text-muted">Cada cambio actualiza el pedido y envía aviso en el chat al instante.</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setTab('chat')}>
                <IconArrowLeft size={16} aria-hidden />
                Volver al chat
              </Button>
            </div>

            {thread.registered ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const code = linkCode.trim().toUpperCase();
                  if (code.length >= 4 && !linkOrder.isPending) linkOrder.mutate(code);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  maxLength={20}
                  value={linkCode}
                  onChange={(e) => setLinkCode(e.target.value)}
                  placeholder="Vincular código de pedido existente"
                  aria-label="Vincular código de pedido"
                  className="h-9 min-w-0 flex-1 rounded-lg border border-line-strong bg-sheet px-3 text-sm text-ink uppercase outline-none focus:border-brand"
                />
                <Button type="submit" size="sm" disabled={linkCode.trim().length < 4 || linkOrder.isPending} loading={linkOrder.isPending}>
                  <IconLink size={16} aria-hidden />
                  Vincular
                </Button>
              </form>
            ) : null}

            {orders.length ? (
              <ul className="space-y-4">
                {orders.map((order) => <OrderCard key={order.id} order={order} onUpdated={refresh} />)}
              </ul>
            ) : (
              <p className="rounded-2xl bg-wash px-4 py-10 text-center text-sm text-muted">
                No hay pedidos vinculados a la cédula {thread.document}.
              </p>
            )}
          </div>
        </div>
      )}
    </Frame>
  );
}

export function SupportAdmin() {
  const [params, set] = useUrlState();
  const bucket = (params.get('estado') || 'pending') as Bucket;
  const q = params.get('q') ?? '';
  const page = Number(params.get('page')) || 1;
  const activeId = params.get('hilo') ?? '';

  const listUrl = `/admin/support${query({ bucket, q, page, pageSize: PAGE_SIZE })}`;
  const { data, error, isPending, isPlaceholderData, refetch } = useQuery({
    queryKey: ['support', 'list', listUrl],
    queryFn: () => api<Counted<SupportThreadRow, Bucket>>(listUrl),
    placeholderData: keepPreviousData,
    refetchInterval: INCOMING,
  });

  return (
    <>
      <h1 className="sr-only">Soporte</h1>

      <div className="grid grid-cols-1 gap-5 lg:h-[calc(100dvh-7.5rem)] lg:min-h-[36rem] lg:grid-cols-[23.5rem_minmax(0,1fr)]">
        <Frame className={cx('flex min-h-0 flex-col overflow-hidden', activeId && 'max-lg:hidden')}>
          <Tabs
            value={bucket}
            onChange={(estado) => set({ estado, page: '', hilo: '' })}
            items={BUCKETS.map(([value, label]) => ({ value, label, count: data?.counts[value] }))}
          />
          <div className="border-b border-line p-3">
            <Search value={q} onSearch={(v) => set({ q: v, page: '' })} placeholder="Cédula, nombre o código" />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
            {error ? (
              <Failed error={error} retry={() => void refetch()} />
            ) : isPending ? (
              <SkeletonRows />
            ) : data?.items.length ? (
              <ul className={cx('divide-y divide-line transition-opacity duration-150', isPlaceholderData && 'opacity-60')}>
                {data.items.map((row) => {
                  const selected = row.id === activeId;
                  const statusMeta = SUPPORT_STATUS_META[row.status];
                  return (
                    <li key={row.id}>
                      <button
                        type="button"
                        onClick={() => set({ hilo: row.id })}
                        className={cx(
                          'block w-full px-4 py-3.5 text-left transition-colors hover:bg-wash',
                          selected && 'bg-brand-wash',
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink">{row.displayName}</p>
                            <p className="tnum text-xs text-muted">CC {row.document}{row.orderCount ? ` · ${row.orderCount} ped.` : ''}</p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <span className="text-[11px] text-muted">{ago(row.lastMessageAt)}</span>
                            {row.unreadAdmin > 0 ? (
                              <span className="tnum rounded-full bg-brand px-1.5 py-0.5 text-[11px] font-semibold text-white">{row.unreadAdmin}</span>
                            ) : null}
                          </div>
                        </div>
                        <p className="mt-1.5 line-clamp-1 text-xs text-text">{row.lastMessage || 'Sin mensajes'}</p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <span className={cx('rounded-full border px-2 py-0.5 text-[11px] font-medium', statusMeta.tone)}>{statusMeta.label}</span>
                          {!row.registered ? (
                            <span className="rounded-full border border-warn/25 bg-warn-wash px-2 py-0.5 text-[11px] font-medium text-warn">Sin registro</span>
                          ) : null}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Empty title={q ? 'Sin coincidencias' : 'No hay conversaciones aquí'}>
                {q ? 'Prueba con otro número de documento, nombre o código.' : 'Las consultas que lleguen desde el chat aparecerán aquí al instante.'}
              </Empty>
            )}
          </div>
          {data ? <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPage={(p) => set({ page: p })} /> : null}
        </Frame>

        <div className={cx('min-h-0', !activeId && 'max-lg:hidden')}>
          {activeId ? (
            <ThreadPane id={activeId} onBack={() => set({ hilo: '' })} />
          ) : (
            <Frame className="grid h-full min-h-[26rem] place-items-center p-8 text-center">
              <div>
                <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-wash text-muted">
                  <IconMessageCircle size={24} aria-hidden />
                </span>
                <p className="mt-4 text-base font-medium text-ink">Elige una conversación</p>
                <p className="mt-1 max-w-sm text-sm text-muted">
                  Selecciona un usuario por su cédula para responder sus dudas o actualizar sus pedidos en tiempo real.
                </p>
              </div>
            </Frame>
          )}
        </div>
      </div>
    </>
  );
}
