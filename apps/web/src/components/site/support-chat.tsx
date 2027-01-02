'use client';
import type { SupportLicense, SupportMe, SupportOrder, SupportSync } from '@athenea/contracts';
import { IconArrowsMaximize, IconLogout, IconX } from '@tabler/icons-react';
import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from 'react';
import { api, ApiError } from '@/lib/api';
import { cop, pastDay } from '@/lib/format';
import { dayKey } from '@/lib/live';
import { joined } from '@/lib/progress';
import { isOpenOrder, keepChat, licenseLeft, mergeMessages, writtenDay } from '@/lib/support';
import { Composer, uploadSupportFile } from '../support-media';
import { itemDetail, orderTotal, ProductThumb, StatusPill } from '../support-order-card';
import { Conversation, useOutbox } from '../support-thread';
import { DOCUMENT_ERROR, isDocument } from './already';
import { Field, PHONE_ERROR, focusWrong, phoneDigits } from './form';
import { siteButton } from './parts';

export interface PendingOrder { code: string; total: number; message: string; idempotencyKey: string }
export interface ChatRequest { message?: string; pendingOrder?: PendingOrder }
type UnregisteredReply = { registered: false; message: string; joinUrl: string };
type Tab = 'chat' | 'orders' | 'licenses';
type Who = { document: string; phone: string };

/** Conversando se pregunta seguido; con el chat quieto, menos. */
const LIVELY_MS = 3_000, CALM_MS = 8_000, TALKING_MS = 60_000;
const LOOK = 'bg-azure text-white';
const STARTERS = ['¿Cómo va mi pedido?', 'Quiero enviar un comprobante de pago', '¿Cuándo me pagan la comisión?', 'Necesito ayuda con una cuenta que compré'];

/** La cédula sola no abre nada: va con el número con el que se registró. */
function IdentifyForm({ pending, onEnter, onClose }: { pending?: PendingOrder; onEnter: (session: SupportMe) => void; onClose: () => void }) {
  const [who, setWho] = useState<Who>({ document: '', phone: '' });
  const [errors, setErrors] = useState<Partial<Who>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [unknown, setUnknown] = useState<UnregisteredReply | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const enter = async (helpWithoutRegistration = false) => {
    if (busy) return;
    const wrong: Partial<Who> = {};
    if (!isDocument(who.document)) wrong.document = DOCUMENT_ERROR;
    if (phoneDigits(who.phone).length !== 10) wrong.phone = PHONE_ERROR;
    setErrors(wrong); setFailed(null);
    if (Object.keys(wrong).length) return focusWrong(form.current);
    setBusy(true);
    try {
      const res = await api<SupportMe | UnregisteredReply>('/support/session', { method: 'POST', body: { ...who, helpWithoutRegistration } });
      if ('messages' in res) return onEnter(res);
      setUnknown(res);
    } catch (error) { setFailed(error instanceof ApiError ? error.message : 'No pudimos revisar tus datos. Intenta de nuevo.'); }
    setBusy(false);
  };
  const field = (key: keyof Who) => ({
    value: who[key], error: errors[key],
    onChange: (e: ChangeEvent<HTMLInputElement>) => { setWho({ ...who, [key]: e.target.value }); setErrors({ ...errors, [key]: undefined }); setFailed(null); setUnknown(null); },
  });

  return (
    <>
      <h2 className="font-display text-piece text-ink">{pending ? 'Tu consulta está lista' : 'Entra a tu conversación'}</h2>
      <p className="mt-2 text-base text-muted">{pending ? <>Entra y te atendemos por aquí: <span className="font-medium text-ink">{pending.code}</span>{pending.total > 0 ? `, ${cop(pending.total)}` : ''}.</> : 'Con los mismos datos con los que te registraste.'}</p>
      <form ref={form} onSubmit={(e) => { e.preventDefault(); void enter(); }} noValidate className="mt-7 space-y-5">
        <Field label="Tu cédula" inputMode="numeric" autoComplete="off" maxLength={18} placeholder="1.234.567.890" {...field('document')} />
        <Field label="Tu WhatsApp" type="tel" inputMode="tel" autoComplete="tel" maxLength={24} placeholder="300 123 4567" {...field('phone')} />
        {failed ? <p role="alert" className="text-sm text-bad">{failed}</p> : null}
        <button type="submit" disabled={busy} aria-busy={busy} className={siteButton('ink', 'w-full')}>{busy ? 'Revisando…' : 'Entrar'}</button>
      </form>
      {unknown ? (
        <div role="status" className="mt-6 rounded-2xl bg-wash p-5 text-base text-text">
          <p>{unknown.message}</p>
          <div className="mt-4 flex flex-col gap-1">
            <Link href={unknown.joinUrl} onClick={onClose} className={siteButton('cyan', 'w-full')}>Registrarme</Link>
            <button type="button" disabled={busy} onClick={() => void enter(true)} className="min-h-11 font-medium text-brand hover:underline disabled:opacity-50">Escribir sin registro</button>
          </div>
        </div>
      ) : (
        <p className="mt-6 text-center text-base text-muted">¿Aún no te registras? <Link href="/unirme" onClick={onClose} className="font-medium text-brand underline underline-offset-3 hover:text-ink">Hazlo aquí</Link></p>
      )}
    </>
  );
}

/** Cómo es por dentro, antes de entrar. */
const Sample = () => (
  <div className="hidden lg:block">
    <h1 className="max-w-[14ch] font-display text-title text-white">Escríbenos y sigue tus pedidos aquí</h1>
    <div aria-hidden className="support-sample mt-10 flex max-w-md flex-col gap-3 text-base">
      <p className="max-w-[80%] self-end rounded-2xl bg-azure px-4 py-2.5 text-white">Hola, ¿ya recibieron mi pago?</p>
      <p className="max-w-[80%] self-start rounded-2xl bg-white/10 px-4 py-2.5 text-white">Sí, ya lo vimos. Te dejo la cuenta por aquí en unos minutos.</p>
      <p className="self-center pt-2 text-sm text-mist">Tu pedido <span className="ml-2 inline-block rounded-full bg-cyan px-2.5 py-0.5 font-medium text-night">Entregado</span></p>
    </div>
  </div>
);

function Orders({ orders, onNavigate }: { orders: SupportOrder[]; onNavigate: () => void }) {
  if (!orders.length) {
    return (
      <div className="m-auto px-6 py-12 text-center">
        <p className="font-display text-item text-ink">Todavía no tienes pedidos</p>
        <p className="mx-auto mt-1.5 max-w-[34ch] text-base text-muted">Cuando hagas uno, aquí ves cómo va.</p>
        <Link href="/catalogo" onClick={onNavigate} className={siteButton('outline', 'mt-6')}>Ver el catálogo</Link>
      </div>
    );
  }
  return (
    <ul className="divide-y divide-line px-5">
      {orders.map((order) => (
        <li key={order.id} className="py-5">
          <div className="flex items-center justify-between gap-3 text-sm text-muted"><span>{pastDay(order.createdAt)} · <span className="select-all">{order.code}</span></span><StatusPill status={order.status} /></div>
          <ul className="mt-3 space-y-3">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-center gap-3">
                <ProductThumb item={item} width={160} className="size-12 rounded-xl" />
                <div className="min-w-0 flex-1 text-base">
                  <p className="line-clamp-2 leading-snug font-medium text-ink">{item.productSlug ? <Link href={`/producto/${item.productSlug}`} onClick={onNavigate} className="hover:underline">{item.productName}</Link> : item.productName}</p>
                  {itemDetail(item) ? <p className="text-sm text-muted">{itemDetail(item)}</p> : null}
                </div>
              </li>
            ))}
          </ul>
          <p className="tnum mt-3 text-base font-medium text-ink">{orderTotal(order)}</p>
          {order.statusNote ? <p className="mt-1 text-sm whitespace-pre-line text-text">{order.statusNote}</p> : null}
        </li>
      ))}
    </ul>
  );
}

/** Lo que tiene activo, primero lo que vence antes. */
function Licenses({ licenses }: { licenses: SupportLicense[] }) {
  const today = dayKey(Date.now());
  return (
    <ul className="divide-y divide-line px-5">
      {licenses.map((license) => {
        const { text, soon } = licenseLeft(license, today);
        return (
          <li key={license.id} className="flex items-baseline justify-between gap-4 py-4 text-base">
            <div className="min-w-0">
              <p className="line-clamp-2 leading-snug font-medium text-ink">{license.name}</p>
              <p className="text-sm text-muted">{[license.plan, license.expiresOn ? `hasta el ${writtenDay(license.expiresOn)}` : ''].filter(Boolean).join(' · ')}</p>
            </div>
            <p className={`tnum shrink-0 text-sm font-medium ${soon ? 'text-warn' : 'text-ok'}`}>{text}</p>
          </li>
        );
      })}
    </ul>
  );
}

const Tabs = ({ tab, onTab, open, licenses, className = '' }: { tab: Tab; onTab: (tab: Tab) => void; open: number; licenses: number; className?: string }) => (
  <div role="group" aria-label="Qué ver" className={`flex rounded-full bg-ink/6 p-1 ${className}`}>
    {([['chat', 'Chat'], ['orders', 'Pedidos'], ...(licenses ? [['licenses', 'Licencias'] as const] : [])] as const).map(([value, label]) => (
      <button key={value} type="button" aria-pressed={tab === value} onClick={() => onTab(value)} className={`flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium transition-[background-color,color] sm:px-3.5 duration-200 ${tab === value ? 'bg-white text-ink shadow-button' : 'text-muted hover:text-ink'}`}>
        {label}{value === 'orders' && open ? <span className="tnum text-brand">{open}<span className="sr-only"> en camino</span></span> : null}
      </button>
    ))}
  </div>
);

const SIDE_TITLE = 'px-5 pt-6 font-display text-item text-ink max-lg:hidden';
const ROUND = 'grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-ink/6 hover:text-ink';
const noop = () => {};

/** El único chat de la página: un cuadro sobre lo que se está viendo o, en `/soporte`, la pantalla completa. */
export function SupportChat({ open, mode = 'dialog', request, onConsumed = noop, onClose = noop }: { open: boolean; mode?: 'dialog' | 'page'; request?: ChatRequest; onConsumed?: () => void; onClose?: () => void }) {
  const isPage = mode === 'page';
  const dialog = useRef<HTMLDialogElement>(null);
  const [checked, setChecked] = useState(false);
  const [session, setSession] = useState<SupportMe | null>(null);
  const [draft, setDraft] = useState('');
  const [picked, setTab] = useState<Tab>('chat');
  const [problem, setProblem] = useState<string | null>(null);
  const known = useRef<{ last?: string; version?: number; resync?: boolean }>({});
  const talked = useRef(0);
  const inside = session !== null;

  useEffect(() => { known.current = session ? { ...known.current, last: session.messages.at(-1)?.id, version: session.version } : {}; }, [session]);

  const apply = useCallback((sync: SupportSync) => {
    if (!sync.changed) return;
    talked.current = Date.now();
    // Si entre lo que se tenía y esto hubo otro cambio (un pedido, algo del panel), se pregunta otra vez por todo
    const full = sync.orders !== undefined, skipped = !full && known.current.version !== undefined && sync.version !== known.current.version + 1;
    if (full) known.current.resync = false; else if (skipped) known.current.resync = true; else known.current.version = sync.version;
    setSession((prev) => prev && { ...prev, version: skipped ? prev.version : sync.version, status: sync.status ?? prev.status, messages: mergeMessages(prev.messages, sync.messages ?? []), orders: sync.orders ?? prev.orders, licenses: sync.licenses ?? prev.licenses });
  }, []);

  const outbox = useOutbox(async (text, file) => {
    try { apply(file ? await uploadSupportFile<SupportSync>('/support/messages/upload', file, text) : await api<SupportSync>('/support/messages', { method: 'POST', body: { text } })); }
    catch (error) { if (error instanceof ApiError && error.status === 401) setSession(null); throw error; }
  });

  // Solo mientras está abierto: cerrado, quien avisa es el punto junto a «Soporte»
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el || open === el.open) return;
    if (!open) el.close(); else if (window.matchMedia('(width < 40rem)').matches) el.showModal(); else el.show();
  }, [open]);

  useEffect(() => {
    if (!open || checked) return;
    let gone = false;
    api<SupportMe | { active: false }>('/support/me')
      .then((res) => { if (gone) return; const next = 'active' in res ? null : res; setSession(next); keepChat(next !== null); }, () => undefined)
      .finally(() => { if (!gone) setChecked(true); });
    return () => { gone = true; };
  }, [open, checked]);

  const { add } = outbox, asked = useRef<ChatRequest>(undefined);
  useEffect(() => {
    if (!request || request === asked.current) return;
    setTab('chat');
    if (!session) return;
    asked.current = request; onConsumed(); setProblem(null);
    const { pendingOrder: order, message } = request;
    if (order && session.registered) api<SupportSync>('/support/orders/claim', { method: 'POST', body: { idempotencyKey: order.idempotencyKey } }).then(apply, (error: Error) => setProblem(error instanceof ApiError ? error.message : 'No pudimos traer tu pedido. Escríbenos su código.'));
    // Sin registro no se puede unir el pedido a una cédula: va escrito, con su código
    else if (order?.message ?? message) add((order?.message ?? message)!);
  }, [request, session, onConsumed, apply, add]);

  useEffect(() => {
    if (!open || !inside) return;
    let stopped = false, timer: ReturnType<typeof setTimeout> | undefined;
    const later = (slow = false) => { clearTimeout(timer); if (!stopped && !document.hidden) timer = setTimeout(() => void look(), (slow || Date.now() - talked.current > TALKING_MS ? CALM_MS : LIVELY_MS) + Math.random() * 1_000); };
    const look = async () => {
      const { version, last, resync } = known.current, params = new URLSearchParams();
      if (!resync) { if (last) params.set('after', last); if (version !== undefined) params.set('v', String(version)); }
      try { const sync = await api<SupportSync>(`/support/sync?${params.toString()}`); if (!stopped) apply(sync); later(); }
      catch (error) { if (error instanceof ApiError && error.status === 401) { if (!stopped) setSession(null); } else later(true); }
    };
    const back = () => { clearTimeout(timer); if (!document.hidden) void look(); };
    talked.current = Date.now(); later();
    document.addEventListener('visibilitychange', back);
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', back); };
  }, [open, inside, apply]);

  useEffect(() => {
    if (!open || isPage) return;
    const keys = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', keys);
    return () => document.removeEventListener('keydown', keys);
  }, [open, isPage, onClose]);

  const enter = useCallback((next: SupportMe) => { setSession(next); keepChat(true); if (next.registered) joined(); }, []);
  const leave = async () => {
    await api('/support/logout', { method: 'POST' }).catch(() => undefined);
    setSession(null); keepChat(false); setDraft(''); setTab('chat'); setProblem(null);
  };

  const form = <IdentifyForm pending={request?.pendingOrder} onEnter={enter} onClose={onClose} />;
  const licenses = session?.licenses ?? [], running = session?.orders.filter(isOpenOrder).length ?? 0, side = isPage && !!(session?.orders.length || licenses.length);
  // Si se queda sin licencias mientras las mira, vuelve a la conversación
  const tab = picked === 'licenses' && !licenses.length ? 'chat' : picked;
  const talk = session ? (
    <div className={`flex min-h-0 min-w-0 flex-1 flex-col ${tab !== 'chat' ? side ? 'max-lg:hidden' : 'hidden' : ''}`}>
      <Conversation side="USER" look={LOOK} messages={session.messages} orders={session.orders} sending={outbox.sending} onRetry={outbox.retry} onDrop={outbox.drop} linked onNavigate={onClose} className={isPage ? 'mx-auto w-full max-w-3xl' : ''}
        top={session.broadcastUrl ? <p className="mb-auto pb-4 text-center text-sm text-muted">Entérate de lo nuevo en el <a href={session.broadcastUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-brand underline underline-offset-3 hover:text-ink">canal de novedades</a></p> : null}
        empty={(
          <div>
            <p className="font-display text-piece text-ink">{session.firstName ? `Hola, ${session.firstName}.` : 'Hola.'} ¿En qué te ayudamos?</p>
            <ul className="mt-5 flex flex-col items-start gap-2">
              {STARTERS.map((text) => <li key={text}><button type="button" onClick={() => add(text)} className="min-h-11 rounded-2xl border border-line-strong px-4 py-2 text-left text-base text-ink transition-colors hover:border-ink hover:bg-ice">{text}</button></li>)}
            </ul>
          </div>
        )} />
      <div className={`shrink-0 px-3 pt-1 ${isPage ? 'mx-auto w-full max-w-3xl pb-3 sm:px-5 lg:pb-5' : 'pb-[max(0.75rem,env(safe-area-inset-bottom))]'}`}>
        {problem ? <p role="alert" className="mb-2 px-3 text-sm text-bad">{problem}</p> : null}
        <Composer draft={draft} onDraft={setDraft} onSend={add} label="Tu mensaje" placeholder="Escribe tu mensaje" look={`${LOOK} hover:bg-ink`} />
      </div>
    </div>
  ) : null;
  const orders = session ? <Orders orders={session.orders} onNavigate={onClose} /> : null;

  if (isPage) {
    if (!session) {
      return (
        <div className="support-room mx-auto grid w-full max-w-[72rem] items-center gap-12 px-5 py-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,27rem)] lg:px-10">
          <Sample />
          <div className={`mx-auto w-full max-w-md rounded-3xl bg-white p-7 text-text transition-opacity duration-200 sm:p-9 ${checked ? '' : 'opacity-0'}`}>{form}</div>
        </div>
      );
    }
    return (
      <div className="support-room flex flex-col bg-white text-text">
        <h1 className="sr-only">Soporte</h1>
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line py-2 pr-3 pl-3 lg:pl-6">
          {session.registered ? <Tabs tab={tab} onTab={setTab} open={running} licenses={licenses.length} className={side ? 'lg:hidden' : ''} /> : null}
          <p className={`min-w-0 truncate text-base text-muted ${session.registered && !side ? 'hidden' : session.registered ? 'max-lg:hidden' : 'pl-2'}`}><span className="font-medium text-ink">{session.firstName ?? 'Sin registro'}</span> · cédula {session.documentMask}</p>
          <button type="button" onClick={() => void leave()} className="inline-flex h-10 items-center gap-2 rounded-full px-3 text-sm font-medium text-muted transition-colors hover:bg-ink/6 hover:text-ink"><IconLogout size={16} aria-hidden />Salir</button>
        </div>
        <div className="flex min-h-0 flex-1">
          {talk}
          {side || tab === 'orders' ? <aside aria-label="Tus licencias y pedidos" className={`flex min-h-0 flex-col overflow-y-auto [scrollbar-width:thin] ${side ? 'max-lg:flex-1 lg:w-96 lg:shrink-0 lg:border-l lg:border-line' : 'mx-auto w-full max-w-3xl flex-1'} ${tab === 'chat' ? 'max-lg:hidden' : ''}`}>
            {licenses.length ? <section aria-label="Tus licencias" className={tab === 'orders' ? 'max-lg:hidden' : ''}><h2 className={SIDE_TITLE}>Tus licencias</h2><Licenses licenses={licenses} /></section> : null}
            <section aria-label="Tus pedidos" className={`flex flex-1 flex-col ${tab === 'licenses' ? 'max-lg:hidden' : ''}`}>{side ? <h2 className={SIDE_TITLE}>Tus pedidos</h2> : null}{orders}</section>
          </aside> : null}
        </div>
      </div>
    );
  }

  return (
    <dialog ref={dialog} aria-label="Soporte ATHENEA+" onCancel={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); onClose(); }}
      className="support-dialog fixed inset-0 z-50 m-0 hidden h-dvh max-h-none w-full max-w-none flex-col overflow-hidden bg-white p-0 text-text shadow-float open:flex sm:inset-auto sm:right-5 sm:bottom-5 sm:h-[min(44rem,calc(100dvh-2.5rem))] sm:w-[27rem] sm:rounded-3xl">
      <div className="flex shrink-0 items-center gap-1 border-b border-line py-2 pr-2 pl-3 pt-[calc(env(safe-area-inset-top,0px)+0.5rem)]">
        <div className="min-w-0 flex-1">{session?.registered ? <Tabs tab={tab} onTab={setTab} open={running} licenses={licenses.length} className="w-fit" /> : <p className="pl-2 font-display text-item text-ink">Soporte</p>}</div>
        {session ? <Link href="/soporte" onClick={onClose} aria-label="Abrir en pantalla completa" className={ROUND}><IconArrowsMaximize size={20} aria-hidden /></Link> : null}
        <button type="button" onClick={onClose} aria-label="Cerrar" className={ROUND}><IconX size={20} aria-hidden /></button>
      </div>
      {!checked ? <div className="flex-1" aria-busy="true" /> : session ? <>{talk}{tab === 'chat' ? null : <div className="flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-width:thin]">{tab === 'orders' ? orders : <Licenses licenses={licenses} />}</div>}</> : <div className="min-h-0 flex-1 overflow-y-auto"><div className="mx-auto max-w-sm px-6 py-8">{form}</div></div>}
    </dialog>
  );
}
