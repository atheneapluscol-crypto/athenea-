'use client';
import type { SupportAttachment, SupportMessage, SupportOrder } from '@athenea/contracts';
import { IconArrowDown, IconCheck, IconCopy } from '@tabler/icons-react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { pastDay, timeOfDay } from '@/lib/format';
import { noticeNote, ORDER_STATUS_META, readLines, sameTurn, startsNewDay } from '@/lib/support';
import { Attachments } from './support-media';
import { OrderMessageCard } from './support-order-card';

/** Lo que ya se escribió y todavía va en camino. */
export interface Outgoing { id: string; text: string; file: File | null; url: string | null; at: string; error?: string }

/** Lo escrito se ve enseguida y sale en orden, uno detrás de otro. Si no salió, queda ahí para intentarlo otra vez. */
export function useOutbox(post: (text: string, file: File | null) => Promise<unknown>) {
  const [sending, setSending] = useState<Outgoing[]>([]);
  const line = useRef<Promise<unknown>>(Promise.resolve()), send = useRef(post);
  useEffect(() => { send.current = post; });
  const drop = (item: Outgoing) => { setSending((all) => all.filter((x) => x.id !== item.id)); if (item.url) URL.revokeObjectURL(item.url); };
  const run = (item: Outgoing) => {
    line.current = line.current.then(() => send.current(item.text, item.file)).then(() => drop(item), (error: Error) => setSending((all) => all.map((x) => (x.id === item.id ? { ...x, error: error.message } : x))));
  };
  return {
    sending, drop,
    add: (text: string, file: File | null = null) => { const item: Outgoing = { id: crypto.randomUUID(), text, file, url: file ? URL.createObjectURL(file) : null, at: new Date().toISOString() }; setSending((all) => [...all, item]); run(item); },
    retry: (item: Outgoing) => { setSending((all) => all.map((x) => (x.id === item.id ? { ...x, error: undefined } : x))); run(item); },
  };
}

function Copy({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => { if (!done) return; const timer = setTimeout(() => setDone(false), 1600); return () => clearTimeout(timer); }, [done]);
  return (
    <div className="flex items-center gap-2">
      <p className="min-w-0 flex-1"><span className="block text-sm opacity-70">{label}</span><span className="font-medium select-all">{value}</span></p>
      <button type="button" onClick={() => void navigator.clipboard.writeText(value).then(() => setDone(true), () => undefined)} aria-label={done ? `${label}: copiado` : `Copiar ${label.toLowerCase()}`} className="grid size-10 shrink-0 place-items-center rounded-full transition-colors hover:bg-current/12">
        {done ? <IconCheck size={20} aria-hidden /> : <IconCopy size={20} aria-hidden />}
      </button>
    </div>
  );
}
const LINK = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)])/;
const Words = ({ text }: { text: string }) => (
  <p className="whitespace-pre-line">{text.split(LINK).map((part, i) => (i % 2 ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{part}</a> : part))}</p>
);

function Bubble({ mine, look, faded = false, text, files = [] }: { mine: boolean; look: string; faded?: boolean; text: string; files?: SupportAttachment[] }) {
  const parts = readLines(text), photo = files.some((f) => f.kind === 'image');
  return (
    <div className={`flex max-w-[min(85%,34rem)] flex-col gap-2 rounded-2xl text-base leading-relaxed transition-opacity duration-200 [overflow-wrap:anywhere] ${photo ? 'p-1.5' : 'px-4 py-2.5'} ${mine ? look : 'bg-ink/6 text-ink'} ${faded ? 'opacity-65' : ''}`}>
      {files.length ? <Attachments items={files} /> : null}
      {parts.length ? <div className={`space-y-2 ${photo ? 'px-2.5 pb-1' : ''}`}>{parts.map((part, i) => (part.kind === 'text' ? <Words key={i} text={part.text} /> : <Copy key={i} label={part.label} value={part.value} />))}</div> : null}
    </div>
  );
}

/** Lo que dice la página y no una persona: una línea fina en el centro, sin globo. */
function Notice({ message }: { message: SupportMessage }) {
  const { orderCode, status } = message.meta, note = noticeNote(message);
  return (
    <div className="mx-auto max-w-[44ch] text-center text-sm text-pretty text-muted">
      {orderCode ? <p>Pedido <span className="font-medium text-ink">{orderCode}</span>{status ? <span className={`ml-2 inline-block rounded-full px-2.5 py-0.5 font-medium ${ORDER_STATUS_META[status].tone}`}>{ORDER_STATUS_META[status].label}</span> : null}</p> : null}
      {note ? <p className={`whitespace-pre-line ${orderCode ? 'mt-1' : ''}`}>{note}</p> : null}
    </div>
  );
}

/**
 * La conversación, igual para las dos partes: cada una ve lo suyo a la derecha. Se queda abajo mientras se está abajo;
 * leyendo algo de antes no salta, y avisa si llegó algo.
 */
export function Conversation({ side, look, messages, orders, sending, onRetry, onDrop, onOlder, older = false, linked = false, onNavigate, top, empty, className = '' }: {
  side: 'USER' | 'ADMIN'; look: string; messages: SupportMessage[]; orders: SupportOrder[]; sending: Outgoing[]; onRetry: (item: Outgoing) => void; onDrop: (item: Outgoing) => void;
  /** Trae lo de antes, si hay. */ onOlder?: () => void; older?: boolean; linked?: boolean; onNavigate?: () => void; top?: ReactNode; empty: ReactNode; className?: string;
}) {
  const box = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null), stuck = useRef(true), from = useRef(0), seen = useRef({ first: '', last: '', height: 0 });
  const [news, setNews] = useState(false);
  const codes = new Map(orders.map((o) => [o.code, o])), first = messages[0]?.id ?? '', last = messages.at(-1)?.id ?? '';
  const toEnd = (smooth = false) => { stuck.current = true; setNews(false); box.current?.scrollTo({ top: box.current.scrollHeight, behavior: smooth ? 'smooth' : 'instant' }); };

  /** Solo se suelta del final si la persona sube: que el contenido crezca también la deja lejos del final, y no es lo mismo. */
  const follow = () => {
    const { scrollTop, scrollHeight, clientHeight } = box.current!;
    if (!clientHeight) return;
    if (scrollHeight - scrollTop - clientHeight < 60) { stuck.current = true; setNews(false); } else if (scrollTop < from.current) stuck.current = false;
    from.current = scrollTop;
  };
  useLayoutEffect(() => {
    const el = box.current!, before = seen.current;
    if (before.first && first !== before.first && !stuck.current) el.scrollTop += el.scrollHeight - before.height;
    else if (before.last && last !== before.last && !stuck.current) setNews(true);
    seen.current = { first, last, height: el.scrollHeight };
  }, [first, last]);
  // Una imagen que termina de llegar o el teclado que se abre también cambian el alto
  useEffect(() => {
    const el = box.current!, keep = new ResizeObserver(() => { if (!el.clientHeight) { from.current = 0; return; } if (stuck.current) el.scrollTop = el.scrollHeight; seen.current.height = el.scrollHeight; });
    keep.observe(el); keep.observe(body.current!);
    return () => keep.disconnect();
  }, []);
  // Quien escribe quiere ver lo que acaba de escribir
  const count = sending.length, sent = useRef(count);
  useLayoutEffect(() => { if (count > sent.current) toEnd(); sent.current = count; }, [count]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={box} role="log" aria-label="Conversación" tabIndex={0} onScroll={follow}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain -outline-offset-2 [overflow-anchor:none] [scrollbar-width:thin]">
        <div ref={body} className={`flex min-h-full flex-col justify-end px-5 py-6 ${className}`}>
          {top}
          {onOlder ? <button type="button" onClick={onOlder} disabled={older} className="mx-auto mb-4 min-h-10 rounded-full px-4 text-sm font-medium text-brand hover:bg-ink/6 disabled:opacity-50">{older ? 'Buscando…' : 'Ver mensajes anteriores'}</button> : null}
          {messages.length || sending.length ? null : empty}
          {messages.map((m, i) => {
            const mine = m.sender === side, grouped = sameTurn(messages, i), quiet = m.sender === 'SYSTEM' || m.sender === 'BOT', order = m.sender === 'USER' && m.meta.orderCode ? codes.get(m.meta.orderCode) : undefined;
            const closes = !sameTurn(messages, i + 1) && (i < messages.length - 1 || !sending.length);
            return (
              <Fragment key={m.id}>
                {startsNewDay(messages, i) ? <p className="pt-4 pb-1 text-center text-sm font-medium text-muted first:pt-0">{pastDay(m.at)}</p> : null}
                <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'} ${grouped ? 'mt-1' : 'mt-5'}`}>
                  {quiet ? <Notice message={m} /> : (
                    <>
                      {!mine && !grouped ? <p className="mb-1 px-1 text-sm text-muted">{side === 'USER' ? <span className="font-medium text-ink">{m.authorName || 'Equipo'} </span> : null}<time dateTime={m.at}>{timeOfDay(m.at)}</time></p> : null}
                      {order ? <OrderMessageCard order={order} linked={linked} onNavigate={onNavigate} /> : <Bubble mine={mine} look={look} text={m.text} files={m.meta.attachments} />}
                      {mine && closes ? <time dateTime={m.at} className="mt-1 px-1 text-sm text-muted">{timeOfDay(m.at)}</time> : null}
                    </>
                  )}
                </div>
              </Fragment>
            );
          })}
          {sending.map((item, i) => (
            <div key={item.id} className={`flex flex-col items-end ${i ? 'mt-1' : 'mt-5'}`}>
              <Bubble mine look={look} faded text={item.text} files={item.file && item.url ? [{ id: item.id, url: item.url, name: item.file.name, mime: item.file.type, size: item.file.size, kind: item.file.type.startsWith('image/') ? 'image' : 'audio' }] : undefined} />
              {item.error ? (
                <p role="alert" className="mt-1 flex flex-wrap items-center justify-end gap-x-3 px-1 text-sm text-bad">{item.error}
                  <button type="button" onClick={() => onRetry(item)} className="min-h-8 font-medium underline underline-offset-2">Reintentar</button>
                  <button type="button" onClick={() => onDrop(item)} className="min-h-8 text-muted underline underline-offset-2">Quitar</button>
                </p>
              ) : i === sending.length - 1 ? <p className="mt-1 px-1 text-sm text-muted">Enviando…</p> : null}
            </div>
          ))}
        </div>
      </div>
      {news ? <button type="button" onClick={() => toEnd(true)} className="support-news absolute bottom-3 left-1/2 inline-flex h-10 -translate-x-1/2 items-center gap-2 rounded-full bg-ink px-4 text-sm font-medium text-sheet shadow-float"><IconArrowDown size={16} aria-hidden />Mensaje nuevo</button> : null}
    </div>
  );
}
