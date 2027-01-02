'use client';
import type { SupportMe, SupportMessage, SupportOrder, SupportStatus, SupportSync } from '@athenea/contracts';
import { IconArrowRight, IconArrowUp, IconBrandWhatsapp, IconCheck, IconClock, IconLogout, IconMaximize, IconMessageCircle, IconMicrophone, IconPackage, IconX } from '@tabler/icons-react';
import Link from 'next/link';
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { api, ApiError } from '@/lib/api';
import { cop, pastDay, timeOfDay } from '@/lib/format';
import { joined } from '@/lib/progress';
import { cleanSystemText, isActiveLicense, ORDER_STATUS_META, sameTurn, startsNewDay } from '@/lib/support';
import { AttachmentList, MediaButtons, StagedAttachment, uploadSupportFile, useVoiceRecorder, validatePickedFile } from '../support-media';
import { OrderMessageCard, ProductThumb } from '../support-order-card';
import { DOCUMENT_ERROR, isDocument } from './already';
import { siteButton } from './parts';

export interface PendingOrder {
  code: string;
  total: number;
  message: string;
  idempotencyKey: string;
}

export interface ChatRequest {
  message?: string;
  pendingOrder?: PendingOrder;
}

type UnregisteredReply = { registered: false; message: string; joinUrl: string };
type Tab = 'chat' | 'orders';

const POLL_MS = 3_000;
const POLL_JITTER_MS = 1_000;
const POLL_BACKOFF_MS = 8_000;

function mergeMessages(prev: SupportMessage[], next: SupportMessage[]) {
  if (!next.length) return prev;
  const map = new Map(prev.map((m) => [m.id, m]));
  for (const m of next) map.set(m.id, m);
  return [...map.values()].toSorted((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

function StatusPill({ status }: { status: SupportOrder['status'] }) {
  const meta = ORDER_STATUS_META[status];
  return <span className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-sm font-medium ${meta.tone}`}>{meta.label}</span>;
}

function ThreadHeader({
  session,
  isPage,
  tab,
  onTab,
  onClose,
  onLogout,
  switching,
}: {
  session: SupportMe | null;
  isPage: boolean;
  tab: Tab;
  onTab: (next: Tab) => void;
  onClose: () => void;
  onLogout: () => void;
  switching: boolean;
}) {
  const activeCount = session ? session.orders.filter(isActiveLicense).length : 0;
  return (
    <header className={`flex shrink-0 items-center justify-between gap-3 border-b border-line bg-white px-5 py-3 ${isPage ? `md:px-8 md:py-3.5 lg:px-10 ${session?.registered ? 'md:grid md:grid-cols-[1fr_auto_1fr]' : ''}` : ''}`}>
      <div className="flex min-w-0 items-center gap-3 md:justify-self-start">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-cyan text-night shadow-button">
          <IconMessageCircle size={20} aria-hidden />
        </span>
        <div className="min-w-0">
          {isPage ? (
            <h1 className="truncate font-display text-base font-semibold text-ink">
              Soporte ATHENEA+
            </h1>
          ) : (
            <h2 className="truncate font-display text-base font-semibold text-ink">Soporte ATHENEA+</h2>
          )}
          <p className="tnum truncate text-sm text-muted">
            {session ? `${session.firstName ? `${session.firstName} · ` : ''}Doc. ${session.documentMask}` : 'Atención y seguimiento de pedidos'}
          </p>
        </div>
      </div>

      {isPage && session?.registered ? (
        <nav aria-label="Secciones de soporte" className="hidden items-center gap-1 rounded-full border border-line bg-wash p-1 md:flex">
          <button
            type="button"
            aria-pressed={tab === 'chat'}
            onClick={() => onTab('chat')}
            className={`inline-flex h-9 items-center gap-2 rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors ${tab === 'chat' ? 'bg-white text-ink shadow-button' : 'text-muted hover:text-ink'}`}
          >
            <IconMessageCircle size={16} className={tab === 'chat' ? 'text-brand' : ''} aria-hidden />
            Conversación
          </button>
          <button
            type="button"
            aria-pressed={tab === 'orders'}
            onClick={() => onTab('orders')}
            className={`tnum inline-flex h-9 items-center gap-2 rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors ${tab === 'orders' ? 'bg-white text-ink shadow-button' : 'text-muted hover:text-ink'}`}
          >
            <IconPackage size={16} className={tab === 'orders' ? 'text-brand' : ''} aria-hidden />
            Mis pedidos
            {activeCount > 0 ? (
              <span className="rounded-full bg-ok-wash px-2 text-sm font-medium text-ok">{activeCount}</span>
            ) : null}
          </button>
        </nav>
      ) : null}

      <div className="flex shrink-0 items-center gap-1.5 md:justify-self-end">
        {isPage && session?.registered && session.broadcastUrl ? (
          <a
            href={session.broadcastUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden h-9 items-center gap-1.5 rounded-full bg-ok-wash px-3.5 text-sm font-medium whitespace-nowrap text-ok transition-colors hover:bg-ok/15 lg:inline-flex"
          >
            <IconBrandWhatsapp size={16} aria-hidden />
            Novedades
          </a>
        ) : null}
        {!isPage ? (
          <Link
            href="/soporte"
            onClick={onClose}
            aria-label="Abrir soporte en página completa"
            title="Abrir en pestaña completa"
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink"
          >
            <IconMaximize size={20} aria-hidden />
          </Link>
        ) : null}
        {session ? (
          <button
            type="button"
            onClick={onLogout}
            disabled={switching}
            aria-label="Cambiar documento"
            title="Cambiar documento"
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-muted transition-colors hover:bg-wash hover:text-ink disabled:opacity-50 ${isPage ? 'border border-line md:px-3' : 'w-9 justify-center px-0'}`}
          >
            <IconLogout size={16} aria-hidden />
            {isPage ? <span className="hidden lg:inline">Cambiar</span> : null}
          </button>
        ) : null}
        {!isPage ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar chat de soporte"
            title="Cerrar"
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink"
          >
            <IconX size={20} aria-hidden />
          </button>
        ) : null}
      </div>
    </header>
  );
}

function IdentifyForm({
  pendingOrder,
  unregistered,
  busy,
  error,
  value,
  framed = false,
  onChange,
  onSubmit,
  onHelp,
  onClose,
}: {
  pendingOrder?: PendingOrder;
  unregistered: UnregisteredReply | null;
  busy: boolean;
  error: string | null;
  value: string;
  framed?: boolean;
  onChange: (next: string) => void;
  onSubmit: (e: FormEvent) => void;
  onHelp: () => void;
  onClose: () => void;
}) {
  return (
    <div className={framed ? 'w-full rounded-3xl border border-white/10 bg-white p-7 shadow-float sm:p-9' : 'mx-auto flex w-full max-w-sm flex-1 flex-col justify-center overflow-y-auto px-6 py-8'}>
      {pendingOrder ? (
        <div className="mb-6 rounded-2xl bg-brand-wash px-4 py-3 text-sm text-ink">
          <p className="font-medium">Consulta lista: <span className="tnum text-brand">{pendingOrder.code}</span></p>
          <p className="mt-0.5 text-muted">
            {pendingOrder.total > 0 ? `${cop(pendingOrder.total)} · ` : ''}Identifícate para vincularla.
          </p>
        </div>
      ) : null}

      <h2 className="font-display text-piece text-ink">Ingresa tu documento</h2>
      <p className="mt-2 text-base leading-relaxed text-muted">
        Usa la cédula con la que te registraste en la capacitación.
      </p>

      <form onSubmit={onSubmit} noValidate className="mt-7 space-y-4">
        <div>
          <label htmlFor="support-doc" className="mb-1.5 block text-sm font-medium text-ink">Número de documento</label>
          <input
            id="support-doc"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={18}
            placeholder="1.234.567.890"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="h-12 w-full rounded-xl border border-line-strong bg-white px-4 text-base text-ink outline-none transition-colors focus:border-brand focus:ring-3 focus:ring-brand/15"
          />
          {error ? <p role="alert" className="mt-1.5 text-sm text-bad">{error}</p> : null}
        </div>
        <button type="submit" disabled={busy} aria-busy={busy} className={siteButton('ink', 'w-full')}>
          {busy ? 'Verificando…' : 'Entrar al chat'}
          {busy ? null : <IconArrowRight size={20} aria-hidden />}
        </button>
      </form>

      {unregistered ? (
        <div className="mt-6 rounded-2xl bg-wash p-4 text-sm text-text">
          <p className="leading-relaxed">{unregistered.message}</p>
          <div className="mt-3.5 flex flex-col gap-2">
            <Link href={unregistered.joinUrl} onClick={onClose} className={siteButton('cyan', 'h-11 w-full text-sm')}>
              Registrarme en capacitación
            </Link>
            <button type="button" disabled={busy} onClick={onHelp} className="h-10 rounded-full text-sm font-medium text-brand hover:underline disabled:opacity-50">
              Necesito ayuda con mi registro
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-6 text-center text-sm text-muted">
          ¿Aún no te has registrado?{' '}
          <Link href="/unirme" onClick={onClose} className="font-medium text-brand underline underline-offset-3 hover:text-ink">
            Ir a Unirme
          </Link>
        </p>
      )}
    </div>
  );
}

function PageEntryIntro() {
  return (
    <div className="hidden flex-col justify-center py-6 text-white lg:flex">
      <div className="inline-flex w-fit items-center gap-2.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-sm text-mist">
        <span className="grid size-6 place-items-center rounded-full bg-cyan text-night">
          <IconMessageCircle size={16} aria-hidden />
        </span>
        Soporte ATHENEA+
      </div>

      <div className="mt-7 max-w-lg">
        <h1 className="font-display text-title text-white">Todo tu seguimiento, en un solo chat</h1>
        <p className="mt-5 text-lead text-mist">
          Resuelve dudas, envía comprobantes o notas de voz y revisa tus licencias activas.
        </p>
        <ul className="mt-10 space-y-5 text-base text-mist">
          <li className="flex items-start gap-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 text-cyan">
              <IconPackage size={20} aria-hidden />
            </span>
            <span><strong className="block font-medium text-white">Licencias y pedidos</strong>Cada activación aparece al instante en «Mis pedidos».</span>
          </li>
          <li className="flex items-start gap-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 text-cyan">
              <IconMicrophone size={20} aria-hidden />
            </span>
            <span><strong className="block font-medium text-white">Imágenes y audios privados</strong>Comparte comprobantes visibles solo para ti y el equipo.</span>
          </li>
          <li className="flex items-start gap-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 text-cyan">
              <IconBrandWhatsapp size={20} aria-hidden />
            </span>
            <span><strong className="block font-medium text-white">Canal de difusión</strong>Acceso directo al registrarte en la plataforma.</span>
          </li>
        </ul>
      </div>
    </div>
  );
}

function MessageRow({
  message,
  order,
  grouped,
  onClose,
}: {
  message: SupportMessage;
  order?: SupportOrder;
  grouped: boolean;
  onClose: () => void;
}) {
  if (message.sender === 'SYSTEM') {
    const body = cleanSystemText(message);
    return (
      <div className="mx-auto w-full max-w-lg rounded-2xl border border-line bg-white px-4 py-3 text-sm text-text shadow-button">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="tnum font-semibold text-ink">
            {message.meta.orderCode ? `Pedido ${message.meta.orderCode}` : 'Actualización'}
          </span>
          <div className="flex items-center gap-2">
            {message.meta.status ? <StatusPill status={message.meta.status} /> : null}
            <time dateTime={message.at} className="text-sm text-muted">{timeOfDay(message.at)}</time>
          </div>
        </div>
        {body ? <p className="mt-1.5 whitespace-pre-line leading-relaxed">{body}</p> : null}
      </div>
    );
  }

  const mine = message.sender === 'USER';
  const isAdmin = message.sender === 'ADMIN';
  const senderLabel = isAdmin ? (message.authorName || 'Equipo') : 'Horario';
  const hasText = Boolean(message.text.trim());
  const hasAttachments = Boolean(message.meta.attachments?.length);

  return (
    <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'} ${grouped ? '-mt-2.5' : ''}`}>
      {!grouped ? (
        <div className={`mb-1 flex items-center gap-1.5 px-1 text-sm text-muted ${mine ? 'flex-row-reverse' : ''}`}>
          {!mine ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-ink/80">
              {isAdmin ? (
                <span className="size-1.5 rounded-full bg-brand" aria-hidden />
              ) : (
                <IconClock size={16} className="text-muted" aria-hidden />
              )}
              {senderLabel}
            </span>
          ) : null}
          <time dateTime={message.at}>{timeOfDay(message.at)}</time>
        </div>
      ) : null}

      {mine && order ? (
        <OrderMessageCard order={order} linkProducts onNavigate={onClose} />
      ) : hasText || hasAttachments ? (
        mine ? (
          <div className="max-w-[min(84%,32rem)] rounded-2xl rounded-br-sm bg-azure px-4 py-2.5 text-base leading-relaxed text-white shadow-button [overflow-wrap:anywhere]">
            {hasText ? <p className="whitespace-pre-line">{message.text}</p> : null}
            <AttachmentList items={message.meta.attachments} inverted />
          </div>
        ) : isAdmin ? (
          <div className="max-w-[min(86%,34rem)] rounded-2xl rounded-bl-sm border border-brand/20 bg-brand-wash px-4 py-2.5 text-base leading-relaxed text-ink shadow-button [overflow-wrap:anywhere]">
            {hasText ? <p className="whitespace-pre-line">{message.text}</p> : null}
            <AttachmentList items={message.meta.attachments} />
          </div>
        ) : (
          <div className="max-w-[min(88%,36rem)] rounded-2xl rounded-bl-sm border border-line bg-white px-4 py-3 text-base leading-relaxed text-text shadow-button [overflow-wrap:anywhere]">
            {hasText ? <p className="whitespace-pre-line">{message.text}</p> : null}
            <AttachmentList items={message.meta.attachments} />
          </div>
        )
      ) : null}

      {message.meta.link ? (
        <Link
          href={message.meta.link.href}
          onClick={onClose}
          className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-1.5 text-sm font-medium text-ink shadow-button transition-colors hover:border-brand/40 hover:bg-brand-wash hover:text-brand"
        >
          {message.meta.link.label}
          <IconArrowRight size={16} aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}

function OrdersList({ orders, wide = false }: { orders: SupportOrder[]; wide?: boolean }) {
  const active = orders.filter(isActiveLicense);
  const pending = orders.filter((o) => !isActiveLicense(o) && o.status !== 'CANCELLED');

  if (!active.length && !pending.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center bg-canvas/60 px-6 py-12 text-center">
        <span className="grid size-12 place-items-center rounded-2xl border border-line bg-white text-muted shadow-button">
          <IconPackage size={24} aria-hidden />
        </span>
        <p className="mt-4 font-display text-item font-semibold text-ink">Aún no tienes licencias activas</p>
        <p className="mt-1.5 max-w-[38ch] text-base text-muted">
          Cuando el equipo active una licencia para tu documento, aparecerá aquí automáticamente.
        </p>
        <Link href="/catalogo" className={siteButton('outline', 'mt-6 h-11 bg-white text-sm shadow-button')}>Ver catálogo</Link>
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-canvas/60 [scrollbar-width:thin]">
      <div className={`space-y-7 px-5 py-6 ${wide ? 'mx-auto w-full max-w-[52rem] md:px-8 md:py-8' : ''}`}>
        <section aria-label="Licencias activas">
          <h2 className="mb-3 px-1 text-sm font-medium text-muted">Licencias activas ({active.length})</h2>
          {active.length ? (
            <ul className="space-y-3">
              {active.map((order) => (
                <li key={order.id} className="rounded-2xl border border-line bg-white p-4 shadow-sheet md:p-5">
                  <div className="flex items-start gap-3.5">
                    {order.items[0] ? (
                      <ProductThumb item={order.items[0]} size="md" />
                    ) : (
                      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-ok-wash text-ok">
                        <IconCheck size={20} aria-hidden />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          {order.items.map((item) => (
                            <p key={item.id} className="text-base font-semibold leading-snug text-ink">
                              {item.quantity > 1 ? `${item.quantity} × ` : ''}{item.productName}
                              {item.variantLabel !== 'Único' ? ` · ${item.variantLabel}` : ''}
                            </p>
                          ))}
                          <p className="tnum mt-0.5 text-sm text-muted">{order.code} · {timeOfDay(order.updatedAt)}</p>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-ok-wash px-2.5 py-0.5 text-sm font-medium text-ok">
                          <IconCheck size={16} aria-hidden />
                          Activa
                        </span>
                      </div>
                      {order.statusNote ? (
                        <p className="mt-3 border-t border-line pt-3 text-sm leading-relaxed text-text">{order.statusNote}</p>
                      ) : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-2xl border border-line bg-white px-4 py-5 text-sm text-muted shadow-button">Aún no tienes licencias activas.</p>
          )}
        </section>

        {pending.length ? (
          <section aria-label="En seguimiento">
            <h2 className="mb-3 px-1 text-sm font-medium text-muted">En seguimiento ({pending.length})</h2>
            <ul className="space-y-3">
              {pending.map((order) => (
                <li key={order.id} className="rounded-2xl border border-line bg-white p-4 shadow-button">
                  <div className="flex items-start gap-3.5">
                    {order.items[0] ? (
                      <ProductThumb item={order.items[0]} size="md" />
                    ) : (
                      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-wash text-muted">
                        <IconPackage size={20} aria-hidden />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="tnum text-base font-semibold text-ink">{order.code}</span>
                        <StatusPill status={order.status} />
                      </div>
                      <p className="mt-1 text-sm text-text">
                        {order.items.map((item) => `${item.quantity} × ${item.productName}`).join(', ')}
                      </p>
                      {order.statusNote ? <p className="mt-1.5 text-sm text-muted">{order.statusNote}</p> : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}

const noop = () => {};

export function SupportChat({
  open,
  mode = 'dialog',
  request,
  onConsumed = noop,
  onClose = noop,
}: {
  open: boolean;
  mode?: 'dialog' | 'page';
  request?: ChatRequest;
  onConsumed?: () => void;
  onClose?: () => void;
}) {
  const isPage = mode === 'page';
  const dialog = useRef<HTMLDialogElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const [checked, setChecked] = useState(false);
  const [session, setSession] = useState<SupportMe | null>(null);
  const [docValue, setDocValue] = useState('');
  const [docError, setDocError] = useState<string | null>(null);
  const [unregistered, setUnregistered] = useState<UnregisteredReply | null>(null);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [tab, setTab] = useState<Tab>('chat');
  const latestRef = useRef<{ lastId?: string; version?: number; resync?: boolean }>({});
  const hasSession = session !== null;

  const pickFile = useCallback((file: File) => {
    const err = validatePickedFile(file);
    if (err) {
      setSendError(err);
      return;
    }
    setSendError(null);
    setAttachment(file);
  }, []);

  const recorder = useVoiceRecorder(pickFile, setSendError);

  useEffect(() => {
    latestRef.current = session
      ? { ...latestRef.current, lastId: session.messages.at(-1)?.id, version: session.version }
      : {};
  }, [session]);

  useLayoutEffect(() => {
    if (isPage) return;
    const el = dialog.current;
    if (!el) return;
    if (!open) {
      if (el.open) el.close();
      return;
    }
    if (el.open) return;
    if (window.matchMedia('(width < 40rem)').matches) el.showModal();
    else el.show();
  }, [open, isPage]);

  const applySync = useCallback((sync: SupportSync) => {
    if (!sync.changed) return;
    const prevVersion = latestRef.current.version;
    const hasFullSnapshot = sync.orders !== undefined;
    // Si una respuesta parcial saltó versiones (p. ej. un pedido vinculado o un cambio del panel en paralelo), se re-sincroniza completo.
    const skippedVersion = !hasFullSnapshot && prevVersion !== undefined && sync.version !== prevVersion + 1;
    if (hasFullSnapshot) latestRef.current.resync = false;
    else if (skippedVersion) latestRef.current.resync = true;
    else latestRef.current.version = sync.version;

    setSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        version: skippedVersion ? prev.version : sync.version,
        status: (sync.status ?? prev.status) as SupportStatus,
        messages: sync.messages ? mergeMessages(prev.messages, sync.messages) : prev.messages,
        orders: sync.orders ?? prev.orders,
      };
    });
  }, []);

  const handlingRef = useRef(false);
  const processPending = useCallback(async (current: SupportMe, pending: ChatRequest) => {
    if (handlingRef.current) return;
    handlingRef.current = true;
    onConsumed();
    try {
      if (pending.pendingOrder && current.registered) {
        const res = await api<SupportSync>('/support/orders/claim', {
          method: 'POST',
          body: { idempotencyKey: pending.pendingOrder.idempotencyKey },
        });
        applySync(res);
      } else if (pending.message) {
        const res = await api<SupportSync>('/support/messages', { method: 'POST', body: { text: pending.message } });
        applySync(res);
      }
    } catch (error) {
      setSendError(error instanceof ApiError ? error.message : 'No pudimos procesar tu solicitud.');
    } finally {
      handlingRef.current = false;
    }
  }, [applySync, onConsumed]);

  useEffect(() => {
    if (!request) return;
    setTab('chat');
    if (session) void processPending(session, request);
  }, [request, session, processPending]);

  useEffect(() => {
    if (!open || checked) return;
    let alive = true;
    api<SupportMe | { active: false }>('/support/me')
      .then((res) => {
        if (!alive) return;
        const next = 'active' in res ? null : res;
        setSession(next);
        setChecked(true);
      })
      .catch(() => {
        if (alive) setChecked(true);
      });
    return () => { alive = false; };
  }, [open, checked]);

  useEffect(() => {
    if (!open || !hasSession) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = (ms: number) => {
      if (stopped) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void tick(), ms);
    };
    const tick = async () => {
      if (stopped) return;
      if (document.hidden) {
        schedule(POLL_MS + Math.floor(Math.random() * POLL_JITTER_MS));
        return;
      }
      const { version, lastId, resync } = latestRef.current;
      const params = new URLSearchParams();
      if (!resync) {
        if (lastId) params.set('after', lastId);
        if (version !== undefined) params.set('v', String(version));
      }
      let nextMs = POLL_MS + Math.floor(Math.random() * POLL_JITTER_MS);
      try {
        const sync = await api<SupportSync>(`/support/sync?${params.toString()}`);
        if (!stopped) applySync(sync);
      } catch (error) {
        if (error instanceof ApiError && error.status === 401 && !stopped) {
          setSession(null);
          return;
        }
        if (error instanceof ApiError && (error.status === 429 || error.status === 503)) {
          nextMs = POLL_BACKOFF_MS + Math.floor(Math.random() * POLL_JITTER_MS);
        }
      }
      schedule(nextMs);
    };
    schedule(POLL_MS + Math.floor(Math.random() * POLL_JITTER_MS));
    const onVisible = () => { if (!document.hidden) void tick(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [open, hasSession, applySync]);

  useEffect(() => {
    if (!open || tab !== 'chat') return;
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [open, tab, session?.messages.length]);

  useEffect(() => {
    if (!open || isPage) return;
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, isPage, onClose]);

  const identify = async (helpWithoutRegistration = false) => {
    if (busy) return;
    if (!isDocument(docValue)) {
      setDocError(DOCUMENT_ERROR);
      return;
    }
    setDocError(null);
    setBusy(true);
    try {
      const res = await api<SupportMe | UnregisteredReply>('/support/session', {
        method: 'POST',
        body: { document: docValue, helpWithoutRegistration },
      });
      if ('messages' in res) {
        setUnregistered(null);
        setSession(res);
        setChecked(true);
        if (res.registered) joined();
      } else {
        setUnregistered(res);
      }
    } catch (error) {
      setDocError(error instanceof ApiError ? error.message : 'No pudimos verificar tu documento.');
    }
    setBusy(false);
  };

  const sendMessage = async (raw: string, fileToSend: File | null = null) => {
    const text = raw.trim();
    if ((!text && !fileToSend) || sending || !session) return;
    setDraft('');
    setAttachment(null);
    setSendError(null);
    setSending(true);
    try {
      const res = fileToSend
        ? await uploadSupportFile<SupportSync>('/support/messages/upload', fileToSend, text)
        : await api<SupportSync>('/support/messages', { method: 'POST', body: { text } });
      applySync(res);
    } catch (error) {
      setDraft(text);
      if (fileToSend) setAttachment(fileToSend);
      if (error instanceof ApiError && error.status === 401) setSession(null);
      else setSendError(error instanceof ApiError ? error.message : 'No se pudo enviar. Intenta de nuevo.');
    }
    setSending(false);
  };

  const logout = async () => {
    setBusy(true);
    recorder.cancel();
    await api('/support/logout', { method: 'POST' }).catch(() => undefined);
    setSession(null);
    setUnregistered(null);
    setDocValue('');
    setDraft('');
    setAttachment(null);
    setSendError(null);
    setTab('chat');
    setBusy(false);
  };

  const onComposerKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void sendMessage(draft, attachment);
    }
  };

  const activeCount = session ? session.orders.filter(isActiveLicense).length : 0;
  const ordersByCode = session ? new Map(session.orders.map((o) => [o.code, o])) : null;

  const conversationBody = session ? (
    <>
      {session.registered && session.broadcastUrl ? (
        <a
          href={session.broadcastUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`mx-4 mt-3 flex items-center justify-between gap-2 rounded-2xl bg-ok-wash px-3.5 py-2 text-sm text-ok transition-colors hover:bg-ok/15 ${isPage ? 'lg:hidden' : ''}`}
        >
          <span className="flex min-w-0 items-center gap-2 font-medium">
            <IconBrandWhatsapp size={20} className="shrink-0" aria-hidden />
            <span className="truncate">Canal de novedades</span>
          </span>
          <span className="shrink-0 font-medium underline underline-offset-2">Unirme</span>
        </a>
      ) : null}

      {session.registered ? (
        <div role="tablist" aria-label="Secciones de soporte" className={`grid grid-cols-2 border-b border-line bg-white px-4 text-sm ${isPage ? 'md:hidden' : ''}`}>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'chat'}
            onClick={() => setTab('chat')}
            className={`h-10 border-b-2 font-medium transition-colors ${tab === 'chat' ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'}`}
          >
            Conversación
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'orders'}
            onClick={() => setTab('orders')}
            className={`tnum h-10 border-b-2 font-medium transition-colors ${tab === 'orders' ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'}`}
          >
            Mis pedidos{activeCount > 0 ? ` (${activeCount})` : ''}
          </button>
        </div>
      ) : null}

      {tab === 'orders' ? (
        <OrdersList orders={session.orders} wide={isPage} />
      ) : (
        <>
          <div ref={logRef} role="log" aria-live="polite" className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-canvas/60 [scrollbar-width:thin]">
            <div className={`space-y-4 px-5 py-6 ${isPage ? 'mx-auto w-full max-w-[56rem] md:px-8 md:py-7' : ''}`}>
              {session.messages.length ? session.messages.map((m, i) => (
                <Fragment key={m.id}>
                  {startsNewDay(session.messages, i) ? (
                    <div className="py-1 text-center">
                      <span className="inline-flex rounded-full border border-line bg-white px-3 py-0.5 text-sm text-muted shadow-button">
                        {pastDay(m.at)}
                      </span>
                    </div>
                  ) : null}
                  <MessageRow
                    message={m}
                    order={m.sender === 'USER' && m.meta.orderCode ? ordersByCode?.get(m.meta.orderCode) : undefined}
                    grouped={sameTurn(session.messages, i)}
                    onClose={onClose}
                  />
                </Fragment>
              )) : (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <span className="grid size-12 place-items-center rounded-2xl border border-line bg-white text-brand shadow-button">
                    <IconMessageCircle size={24} aria-hidden />
                  </span>
                  <p className="mt-4 font-display text-item font-semibold text-ink">¿En qué te ayudamos hoy?</p>
                  <p className="mt-1.5 max-w-[38ch] text-base text-muted">
                    Escribe tu consulta, adjunta una imagen o envía una nota de voz.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className={`shrink-0 border-t border-line bg-white px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] ${isPage ? 'md:px-6 md:py-4' : ''}`}>
            <div className={isPage ? 'mx-auto w-full max-w-[56rem]' : ''}>
              {attachment ? <StagedAttachment file={attachment} onClear={() => setAttachment(null)} /> : null}
              {sendError ? <p role="alert" className="mb-1.5 px-2 text-sm text-bad">{sendError}</p> : null}
              <form
                onSubmit={(e) => { e.preventDefault(); void sendMessage(draft, attachment); }}
                className="flex items-end gap-1 rounded-2xl border border-line-strong bg-wash/50 py-1.5 pr-1.5 pl-2.5 transition-colors focus-within:border-brand focus-within:bg-white focus-within:ring-3 focus-within:ring-brand/15"
              >
                <MediaButtons
                  disabled={sending}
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
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={onComposerKey}
                      placeholder="Escribe tu mensaje…"
                      aria-label="Tu mensaje"
                      className="max-h-28 min-h-9 flex-1 resize-none bg-transparent px-1.5 py-1.5 text-base text-ink outline-none placeholder:text-muted"
                    />
                    <button
                      type="submit"
                      disabled={sending || (!draft.trim() && !attachment)}
                      aria-label="Enviar mensaje"
                      className="grid size-9 shrink-0 place-items-center rounded-xl bg-azure text-white shadow-button transition-colors hover:bg-ink disabled:opacity-35"
                    >
                      <IconArrowUp size={20} aria-hidden />
                    </button>
                  </>
                ) : <div className="flex-1" />}
              </form>
            </div>
          </div>
        </>
      )}
    </>
  ) : null;

  if (isPage) {
    return (
      <div className="flex h-[calc(100dvh-4rem-var(--top)-var(--tabs))] w-full flex-col overflow-hidden text-text lg:h-[calc(100dvh-4rem-var(--top))]">
        {!checked ? (
          <div className="grid flex-1 place-items-center text-base text-mist">Cargando soporte…</div>
        ) : !session ? (
          <div className="mx-auto flex min-h-0 w-full max-w-[72rem] flex-1 flex-col justify-center overflow-y-auto px-5 py-6 lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,27rem)] lg:items-center lg:gap-12 lg:px-10">
            <PageEntryIntro />
            <div className="mx-auto w-full max-w-md lg:max-w-none">
              <IdentifyForm
                pendingOrder={request?.pendingOrder}
                unregistered={unregistered}
                busy={busy}
                error={docError}
                value={docValue}
                framed
                onChange={(v) => { setDocValue(v); setDocError(null); setUnregistered(null); }}
                onSubmit={(e) => { e.preventDefault(); void identify(false); }}
                onHelp={() => void identify(true)}
                onClose={onClose}
              />
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-white">
            <ThreadHeader
              session={session}
              isPage
              tab={tab}
              onTab={setTab}
              onClose={onClose}
              onLogout={() => void logout()}
              switching={busy}
            />
            {conversationBody}
          </div>
        )}
      </div>
    );
  }

  return (
    <dialog
      ref={dialog}
      aria-label="Soporte ATHENEA+"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      className="support-dialog fixed inset-0 z-50 m-0 hidden h-dvh max-h-none w-full max-w-none flex-col overflow-hidden bg-white p-0 text-text shadow-float backdrop:bg-night/60 open:flex sm:inset-auto sm:right-5 sm:bottom-5 sm:h-[min(44rem,calc(100dvh-2.5rem))] sm:w-[29rem] sm:rounded-3xl sm:border sm:border-line"
    >
      <ThreadHeader
        session={session}
        isPage={false}
        tab={tab}
        onTab={setTab}
        onClose={onClose}
        onLogout={() => void logout()}
        switching={busy}
      />
      {!checked ? (
        <div className="grid flex-1 place-items-center text-sm text-muted">Cargando soporte…</div>
      ) : !session ? (
        <IdentifyForm
          pendingOrder={request?.pendingOrder}
          unregistered={unregistered}
          busy={busy}
          error={docError}
          value={docValue}
          onChange={(v) => { setDocValue(v); setDocError(null); setUnregistered(null); }}
          onSubmit={(e) => { e.preventDefault(); void identify(false); }}
          onHelp={() => void identify(true)}
          onClose={onClose}
        />
      ) : conversationBody}
    </dialog>
  );
}
