'use client';
import type { SupportMe, SupportMessage, SupportOrder, SupportStatus, SupportSync } from '@athenea/contracts';
import { IconArrowRight, IconArrowUp, IconBrandWhatsapp, IconLogout, IconMaximize, IconMessageCircle, IconMicrophone, IconPackage, IconX } from '@tabler/icons-react';
import Link from 'next/link';
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { api, ApiError } from '@/lib/api';
import { cop, pastDay, timeOfDay } from '@/lib/format';
import { joined } from '@/lib/progress';
import { cleanSystemText, ORDER_STATUS_META, sameTurn, startsNewDay, SUPPORT_STATUS_META } from '@/lib/support';
import { AttachmentList, MediaButtons, StagedAttachment, uploadSupportFile, useVoiceRecorder, validatePickedFile } from '../support-media';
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
const QUICK_CHIPS = [
  { label: 'Mis pedidos', text: 'Mis pedidos' },
  { label: 'Pagos', text: 'Comisiones y pagos' },
  { label: 'Asesor', text: 'Hablar con un asesor' },
] as const;
const SIDEBAR_SHORTCUTS = [
  { label: 'Ver mis pedidos', text: 'Mis pedidos' },
  { label: 'Comisiones y pagos', text: 'Comisiones y pagos' },
  { label: 'Capacitaciones', text: 'Capacitaciones' },
  { label: 'Hablar con un asesor', text: 'Hablar con un asesor' },
] as const;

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

function SupportStatusPill({ status }: { status: SupportStatus }) {
  const meta = SUPPORT_STATUS_META[status];
  return <span className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-sm font-medium ${meta.tone}`}>{meta.label}</span>;
}

function ThreadHeader({
  session,
  isPage,
  onClose,
  onLogout,
  switching,
}: {
  session: SupportMe | null;
  isPage: boolean;
  onClose: () => void;
  onLogout: () => void;
  switching: boolean;
}) {
  const statusMeta = session ? SUPPORT_STATUS_META[session.status] : null;
  return (
    <header className={`flex shrink-0 items-center gap-3 px-5 py-3.5 ${isPage ? 'border-b border-line bg-white lg:px-8' : ''}`}>
      <span className={`grid size-10 shrink-0 place-items-center rounded-full bg-cyan text-night ${isPage && session ? 'lg:hidden' : ''}`}>
        <IconMessageCircle size={20} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        {isPage ? (
          <h1 className="truncate font-display text-base font-semibold text-ink">
            {session ? 'Conversación de soporte' : 'Soporte ATHENEA+'}
          </h1>
        ) : (
          <h2 className="truncate font-display text-base font-semibold text-ink">Soporte ATHENEA+</h2>
        )}
        <p className="truncate text-sm text-muted">
          {session
            ? `${session.firstName ? `${session.firstName} · ` : ''}Doc. ${session.documentMask}${statusMeta ? ` · ${statusMeta.label}` : ''}`
            : 'Consultas y seguimiento de pedidos'}
        </p>
      </div>
      {isPage && session ? (
        <div className="hidden lg:block"><SupportStatusPill status={session.status} /></div>
      ) : null}
      {!isPage ? (
        <Link
          href="/soporte"
          onClick={onClose}
          aria-label="Abrir soporte en página completa"
          title="Abrir en pestaña completa"
          className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-ice hover:text-ink"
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
          className={`grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-ice hover:text-ink disabled:opacity-50 ${isPage ? 'lg:hidden' : ''}`}
        >
          <IconLogout size={20} aria-hidden />
        </button>
      ) : null}
      {!isPage ? (
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar chat de soporte"
          title="Cerrar"
          className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-ice hover:text-ink"
        >
          <IconX size={20} aria-hidden />
        </button>
      ) : null}
    </header>
  );
}

function IdentifyForm({
  pendingOrder,
  unregistered,
  busy,
  error,
  value,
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
  onChange: (next: string) => void;
  onSubmit: (e: FormEvent) => void;
  onHelp: () => void;
  onClose: () => void;
}) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center overflow-y-auto px-6 py-8">
      {pendingOrder ? (
        <div className="mb-6 rounded-2xl bg-brand-wash px-4 py-3 text-sm text-ink">
          <p className="font-medium">Consulta lista: <span className="tnum text-brand">{pendingOrder.code}</span></p>
          <p className="mt-0.5 text-muted">
            {pendingOrder.total > 0 ? `${cop(pendingOrder.total)} · ` : ''}Identifícate para vincularla a tu documento.
          </p>
        </div>
      ) : null}

      <h2 className="font-display text-piece text-ink">Ingresa tu documento</h2>
      <p className="mt-2.5 text-base leading-relaxed text-muted">
        Usa la cédula con la que te registraste en la capacitación para ubicar tus pedidos y conversaciones.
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
        <div className="mt-6 rounded-2xl bg-ice p-4 text-sm text-text">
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
            Haz la capacitación en Unirme
          </Link>
        </p>
      )}
    </div>
  );
}

function PageEntryIntro() {
  return (
    <div className="hidden flex-col justify-between bg-night p-12 text-white lg:flex xl:p-16">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-full bg-cyan text-night">
          <IconMessageCircle size={20} aria-hidden />
        </span>
        <span className="font-display text-item font-semibold text-white">Soporte ATHENEA+</span>
      </div>

      <div className="max-w-lg">
        <h1 className="font-display text-title text-white">Todo tu seguimiento, en un solo chat</h1>
        <p className="mt-5 text-lead text-mist">
          Resuelve dudas, envía comprobantes o notas de voz y sigue el estado de cada pedido en tiempo real.
        </p>
        <ul className="mt-10 space-y-5 text-base text-mist">
          <li className="flex items-start gap-3.5">
            <IconPackage size={24} className="mt-0.5 shrink-0 text-cyan" aria-hidden />
            <span><strong className="font-medium text-white">Seguimiento real de pedidos.</strong> Cada cambio del equipo te llega al instante en tu conversación.</span>
          </li>
          <li className="flex items-start gap-3.5">
            <IconMicrophone size={24} className="mt-0.5 shrink-0 text-cyan" aria-hidden />
            <span><strong className="font-medium text-white">Imágenes y audios privados.</strong> Comparte comprobantes o notas de voz visibles solo para ti y el equipo.</span>
          </li>
          <li className="flex items-start gap-3.5">
            <IconBrandWhatsapp size={24} className="mt-0.5 shrink-0 text-cyan" aria-hidden />
            <span><strong className="font-medium text-white">Canal de difusión exclusivo.</strong> Al registrarte accedes a novedades y comunicados oficiales.</span>
          </li>
        </ul>
      </div>

      <p className="text-sm text-mist/80">Identificación segura mediante tu número de documento de capacitación.</p>
    </div>
  );
}

function MessageRow({
  message,
  grouped,
  onClose,
}: {
  message: SupportMessage;
  grouped: boolean;
  onClose: () => void;
}) {
  if (message.sender === 'SYSTEM') {
    const body = cleanSystemText(message);
    return (
      <div className="rounded-2xl bg-wash px-4 py-3 text-sm text-text">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="tnum font-medium text-ink">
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
  const senderLabel = isAdmin ? (message.authorName || 'Equipo ATHENEA+') : 'Asistente';
  const hasText = Boolean(message.text.trim());
  const hasAttachments = Boolean(message.meta.attachments?.length);

  return (
    <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'} ${grouped ? '-mt-2.5' : ''}`}>
      {!grouped ? (
        <div className={`mb-1 flex items-center gap-1.5 px-1 text-sm text-muted ${mine ? 'flex-row-reverse' : ''}`}>
          {!mine ? (
            <span className="flex items-center gap-1.5 font-medium text-ink/80">
              {isAdmin ? <span className="size-1.5 rounded-full bg-brand" aria-hidden /> : null}
              {senderLabel}
            </span>
          ) : null}
          <time dateTime={message.at}>{timeOfDay(message.at)}</time>
        </div>
      ) : null}

      {hasText || hasAttachments ? (
        mine ? (
          <div className="max-w-[82%] rounded-3xl rounded-br-lg bg-azure px-4 py-2.5 text-base leading-relaxed text-white [overflow-wrap:anywhere]">
            {hasText ? <p className="whitespace-pre-line">{message.text}</p> : null}
            <AttachmentList items={message.meta.attachments} inverted />
          </div>
        ) : isAdmin ? (
          <div className="max-w-[86%] rounded-3xl rounded-bl-lg bg-brand-wash px-4 py-2.5 text-base leading-relaxed text-ink [overflow-wrap:anywhere]">
            {hasText ? <p className="whitespace-pre-line">{message.text}</p> : null}
            <AttachmentList items={message.meta.attachments} />
          </div>
        ) : (
          <div className="max-w-[92%] px-1 text-base leading-relaxed text-text [overflow-wrap:anywhere]">
            {hasText ? <p className="whitespace-pre-line">{message.text}</p> : null}
            <AttachmentList items={message.meta.attachments} />
          </div>
        )
      ) : null}

      {message.meta.link ? (
        <Link
          href={message.meta.link.href}
          onClick={onClose}
          className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-ice px-3.5 py-1.5 text-sm font-medium text-ink transition-colors hover:bg-brand-wash hover:text-brand"
        >
          {message.meta.link.label}
          <IconArrowRight size={16} aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}

function OrdersList({ orders, wide = false, onAskOrder }: { orders: SupportOrder[]; wide?: boolean; onAskOrder: (code: string) => void }) {
  if (!orders.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <span className="grid size-12 place-items-center rounded-2xl bg-wash text-muted">
          <IconPackage size={24} aria-hidden />
        </span>
        <p className="mt-4 font-display text-base font-semibold text-ink">Aún no tienes pedidos</p>
        <p className="mt-1.5 max-w-[34ch] text-sm text-muted">
          Cuando consultes un producto o cuenta desde el catálogo, aparecerá aquí con su estado actualizado.
        </p>
        <Link href="/catalogo" className={siteButton('outline', 'mt-5 h-10 text-sm')}>Ver catálogo</Link>
      </div>
    );
  }
  return (
    <ul className={`flex-1 space-y-3 overflow-y-auto px-5 py-5 ${wide ? 'mx-auto w-full max-w-3xl md:px-10' : ''}`}>
      {orders.map((order) => (
        <li key={order.id} className="rounded-2xl bg-wash p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="tnum font-display text-base font-semibold text-ink select-all">{order.code}</span>
            <StatusPill status={order.status} />
          </div>
          <ul className="mt-2.5 space-y-1 text-sm text-text">
            {order.items.map((item) => (
              <li key={item.id} className="leading-snug">
                {item.quantity} × {item.productName}
                {item.variantLabel !== 'Único' ? ` (${item.variantLabel})` : ''}
              </li>
            ))}
          </ul>
          {order.statusNote ? (
            <p className="mt-2.5 rounded-xl bg-white px-3 py-2 text-sm leading-relaxed text-ink">
              {order.statusNote}
            </p>
          ) : null}
          <div className="mt-3 flex items-center justify-between gap-3 text-sm">
            <span className="tnum font-medium text-ink">
              {order.total > 0 ? cop(order.total) : 'A consultar'}
              <span className="ml-2 font-normal text-muted">{timeOfDay(order.updatedAt)}</span>
            </span>
            <button
              type="button"
              onClick={() => onAskOrder(order.code)}
              className="font-medium text-brand hover:underline"
            >
              Preguntar
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

function PageSidebar({
  session,
  tab,
  sending,
  switching,
  onTab,
  onShortcut,
  onLogout,
}: {
  session: SupportMe;
  tab: Tab;
  sending: boolean;
  switching: boolean;
  onTab: (next: Tab) => void;
  onShortcut: (text: string) => void;
  onLogout: () => void;
}) {
  return (
    <aside className="hidden w-80 shrink-0 flex-col border-r border-line bg-wash/80 lg:flex">
      <div className="flex items-center gap-3 border-b border-line px-5 py-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-cyan text-night">
          <IconMessageCircle size={20} aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="truncate font-display text-base font-semibold text-ink">
            {session.firstName || 'Soporte ATHENEA+'}
          </p>
          <p className="tnum truncate text-sm text-muted">Doc. {session.documentMask}</p>
        </div>
      </div>

      <div className="flex-1 space-y-6 overflow-y-auto px-4 py-5 [scrollbar-width:thin]">
        {session.registered ? (
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => onTab('chat')}
              className={`flex h-10 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium transition-colors ${tab === 'chat' ? 'bg-white text-ink shadow-button' : 'text-text hover:bg-white/70'}`}
            >
              <IconMessageCircle size={20} className={tab === 'chat' ? 'text-brand' : 'text-muted'} aria-hidden />
              Conversación
            </button>
            <button
              type="button"
              onClick={() => onTab('orders')}
              className={`tnum flex h-10 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-sm font-medium transition-colors ${tab === 'orders' ? 'bg-white text-ink shadow-button' : 'text-text hover:bg-white/70'}`}
            >
              <span className="flex items-center gap-2.5">
                <IconPackage size={20} className={tab === 'orders' ? 'text-brand' : 'text-muted'} aria-hidden />
                Mis pedidos
              </span>
              <span className="rounded-full bg-ice px-2 py-0.5 text-sm text-muted">{session.orders.length}</span>
            </button>
          </div>
        ) : null}

        {session.registered && session.broadcastUrl ? (
          <a
            href={session.broadcastUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 rounded-2xl bg-ok-wash px-3.5 py-3 text-sm text-ok transition-colors hover:bg-ok/15"
          >
            <span className="flex min-w-0 items-center gap-2 font-medium">
              <IconBrandWhatsapp size={20} className="shrink-0" aria-hidden />
              <span className="truncate">Canal de novedades</span>
            </span>
            <span className="shrink-0 underline underline-offset-2">Unirme</span>
          </a>
        ) : null}

        {session.registered ? (
          <div>
            <p className="mb-2 px-2 text-sm font-medium text-muted">Consultas rápidas</p>
            <div className="space-y-1">
              {SIDEBAR_SHORTCUTS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={sending}
                  onClick={() => { onTab('chat'); onShortcut(chip.text); }}
                  className="block w-full rounded-xl px-3 py-2 text-left text-sm text-text transition-colors hover:bg-white hover:text-brand disabled:opacity-50"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {session.registered && session.orders.length ? (
          <div>
            <p className="mb-2 px-2 text-sm font-medium text-muted">Pedidos recientes</p>
            <ul className="space-y-2">
              {session.orders.slice(0, 4).map((order) => (
                <li key={order.id}>
                  <button
                    type="button"
                    onClick={() => { onTab('chat'); onShortcut(`Estado del pedido ${order.code}`); }}
                    className="block w-full rounded-xl bg-white p-3 text-left transition-colors hover:bg-brand-wash"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="tnum text-sm font-semibold text-ink">{order.code}</span>
                      <StatusPill status={order.status} />
                    </div>
                    <p className="tnum mt-1 text-sm text-muted">
                      {order.total > 0 ? cop(order.total) : 'A consultar'}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <div className="border-t border-line p-4">
        <button
          type="button"
          onClick={onLogout}
          disabled={switching}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl text-sm font-medium text-muted transition-colors hover:bg-white hover:text-ink disabled:opacity-50"
        >
          <IconLogout size={20} aria-hidden />
          Cambiar documento
        </button>
      </div>
    </aside>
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
  const latestRef = useRef<{ lastId?: string; version?: number }>({});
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
    latestRef.current = {
      lastId: session?.messages.at(-1)?.id,
      version: session?.version,
    };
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
    setSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        version: sync.version,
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
      const { version, lastId } = latestRef.current;
      const params = new URLSearchParams();
      if (lastId) params.set('after', lastId);
      if (version !== undefined) params.set('v', String(version));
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

  const conversationBody = session ? (
    <>
      {session.registered && session.broadcastUrl ? (
        <a
          href={session.broadcastUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`mx-5 mb-2 flex items-center justify-between gap-2 rounded-2xl bg-ok-wash px-3.5 py-2 text-sm text-ok transition-colors hover:bg-ok/15 ${isPage ? 'lg:hidden' : ''}`}
        >
          <span className="flex min-w-0 items-center gap-2 font-medium">
            <IconBrandWhatsapp size={20} className="shrink-0" aria-hidden />
            <span className="truncate">Canal de difusión de novedades</span>
          </span>
          <span className="shrink-0 font-medium underline underline-offset-2">Unirme</span>
        </a>
      ) : null}

      {session.registered ? (
        <div role="tablist" aria-label="Secciones de soporte" className={`grid grid-cols-2 border-b border-line px-5 text-sm ${isPage ? 'lg:hidden' : ''}`}>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'chat'}
            onClick={() => setTab('chat')}
            className={`h-10 border-b-2 font-medium transition-colors ${tab === 'chat' ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'}`}
          >
            Chat
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'orders'}
            onClick={() => setTab('orders')}
            className={`tnum h-10 border-b-2 font-medium transition-colors ${tab === 'orders' ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'}`}
          >
            Mis pedidos ({session.orders.length})
          </button>
        </div>
      ) : null}

      {tab === 'orders' ? (
        <OrdersList
          orders={session.orders}
          wide={isPage}
          onAskOrder={(code) => {
            setTab('chat');
            void sendMessage(`Estado del pedido ${code}`);
          }}
        />
      ) : (
        <>
          <div ref={logRef} role="log" aria-live="polite" className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
            <div className={`space-y-5 px-5 py-5 ${isPage ? 'mx-auto w-full max-w-3xl md:px-10 md:py-7' : ''}`}>
              {session.messages.map((m, i) => (
                <Fragment key={m.id}>
                  {startsNewDay(session.messages, i) ? (
                    <p className="py-1 text-center text-sm text-muted">{pastDay(m.at)}</p>
                  ) : null}
                  <MessageRow
                    message={m}
                    grouped={sameTurn(session.messages, i)}
                    onClose={onClose}
                  />
                </Fragment>
              ))}
            </div>
          </div>

          <div className={`shrink-0 px-4 pt-1.5 pb-[max(1rem,env(safe-area-inset-bottom))] ${isPage ? 'mx-auto w-full max-w-3xl md:px-8 md:pb-5' : ''}`}>
            {session.registered ? (
              <div className={`mb-2.5 flex items-center gap-1.5 px-1 ${isPage ? 'lg:hidden' : ''}`}>
                {QUICK_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    disabled={sending}
                    onClick={() => void sendMessage(chip.text)}
                    className="rounded-full bg-wash px-3 py-1 text-sm font-medium whitespace-nowrap text-text transition-colors hover:bg-brand-wash hover:text-brand disabled:opacity-50"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            ) : null}

            {attachment ? <StagedAttachment file={attachment} onClear={() => setAttachment(null)} /> : null}
            {sendError ? <p role="alert" className="mb-1.5 px-2 text-sm text-bad">{sendError}</p> : null}
            <form
              onSubmit={(e) => { e.preventDefault(); void sendMessage(draft, attachment); }}
              className="flex items-end gap-1 rounded-2xl border border-line-strong bg-white py-1.5 pr-1.5 pl-2.5 focus-within:border-brand focus-within:ring-3 focus-within:ring-brand/15"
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
                    placeholder="Escribe tu consulta…"
                    aria-label="Tu mensaje"
                    className="max-h-28 min-h-9 flex-1 resize-none bg-transparent px-1.5 py-1.5 text-base text-ink outline-none placeholder:text-muted"
                  />
                  <button
                    type="submit"
                    disabled={sending || (!draft.trim() && !attachment)}
                    aria-label="Enviar mensaje"
                    className="grid size-9 shrink-0 place-items-center rounded-xl bg-azure text-white transition-opacity disabled:opacity-30"
                  >
                    <IconArrowUp size={20} aria-hidden />
                  </button>
                </>
              ) : <div className="flex-1" />}
            </form>
          </div>
        </>
      )}
    </>
  ) : null;

  if (isPage) {
    return (
      <div className="flex h-[calc(100dvh-4rem-var(--top)-var(--tabs))] w-full flex-col overflow-hidden bg-white text-text lg:h-[calc(100dvh-4rem-var(--top))]">
        {!checked ? (
          <div className="grid flex-1 place-items-center text-base text-muted">Cargando soporte…</div>
        ) : !session ? (
          <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-2">
            <PageEntryIntro />
            <div className="flex min-h-0 flex-col bg-white">
              <div className="lg:hidden"><ThreadHeader session={null} isPage onClose={onClose} onLogout={() => void logout()} switching={busy} /></div>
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
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1">
            <PageSidebar
              session={session}
              tab={tab}
              sending={sending}
              switching={busy}
              onTab={setTab}
              onShortcut={(txt) => void sendMessage(txt)}
              onLogout={() => void logout()}
            />
            <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-white">
              <ThreadHeader session={session} isPage onClose={onClose} onLogout={() => void logout()} switching={busy} />
              {conversationBody}
            </div>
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
      <ThreadHeader session={session} isPage={false} onClose={onClose} onLogout={() => void logout()} switching={busy} />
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
