'use client';
import type { ChatCard, ChatFile, ChatMessage, SupplyOverview } from '@athenea/contracts';
import { IconChevronRight, IconDownload, IconFileSpreadsheet } from '@tabler/icons-react';
import { useRouter } from 'next/navigation';
import { Fragment, useState, type ReactNode } from 'react';
import { KINDS, useTalking } from '@/lib/assistant';
import { count, plural } from '@/lib/format';
import { Button, buttonClass, cx } from './ui';

/** Lo que se abre en toda la ventana: los cambios de una clase, de un proveedor o de una hoja. */
export type Opening = ChatCard & { doc?: string };

/** `**así**` lo escribe la inteligencia artificial; `*así*`, `_así_` y los enlaces, el bot. Lo demás queda como texto. */
const MARKS = /\*\*(.+?)\*\*|\*([^*\s](?:[^*]*[^*\s])?)\*|(?<![\p{L}\d])_([^_\s](?:[^_]*[^_\s])?)_(?![\p{L}\d])|(https:\/\/[^\s<>"]+[^\s<>".,;:!?)])/gu;
function inline(line: string) {
  const out: ReactNode[] = []; let from = 0;
  for (const m of line.matchAll(MARKS)) {
    if (m.index > from) out.push(line.slice(from, m.index));
    const [whole, strong, bold, soft, url] = m, key = m.index; from = m.index + whole.length;
    out.push(url ? <a key={key} href={url} target="_blank" rel="noreferrer" className="font-medium text-brand hover:underline">{url.replace(/^https:\/\/(www\.)?/, '').slice(0, 40)}</a> : soft ? <span key={key} className="text-muted">{soft}</span> : <strong key={key} className="font-medium text-ink">{strong ?? bold}</strong>);
  }
  return [...out, line.slice(from)];
}
export function Words({ text }: { text: string }) {
  const blocks: ReactNode[] = []; let list: string[] = [], lines: string[] = [];
  const flush = () => {
    if (list.length) blocks.push(<ul key={blocks.length} className="list-disc space-y-1 pl-4.5 marker:text-muted">{list.map((l, i) => <li key={i}>{inline(l)}</li>)}</ul>);
    if (lines.length) blocks.push(<p key={blocks.length}>{lines.map((l, i) => <Fragment key={i}>{i ? <br /> : null}{inline(l)}</Fragment>)}</p>);
    list = []; lines = [];
  };
  for (const line of text.split('\n')) { const item = /^\s*[-•*]\s+(.+)/.exec(line)?.[1]; if (!line.trim() || (item ? lines.length : list.length)) flush(); if (item) list.push(item); else if (line.trim()) lines.push(line.trim()); }
  flush();
  return <div className="space-y-2.5 [overflow-wrap:anywhere]">{blocks}</div>;
}

const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1);
/** Un renglón que lleva a los cambios de esa clase. */
export function Door({ to, n, odd = 0, onOpen }: { to: Opening; n: number; odd?: number; onOpen: (to: Opening) => void }) {
  return (
    <button type="button" onClick={() => onOpen(to)} className="group flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-1.5 text-left transition-colors duration-150 -outline-offset-2 hover:bg-ink/4">
      <span className="tnum min-w-10 text-lg font-semibold text-ink">{count(n)}</span>
      <span className="min-w-0 flex-1 text-ink">{capital(KINDS[to.kind][n === 1 ? 'one' : 'many'])}{to.supplier || odd ? <span className={cx('tnum block truncate', to.supplier ? 'text-muted' : 'text-warn')}>{to.supplier ?? `${count(odd)} por mirar con calma`}</span> : null}</span>
      <IconChevronRight size={18} className="shrink-0 text-muted transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />
    </button>
  );
}

const weight = (bytes: number) => (bytes < 1_048_576 ? `${count(Math.max(1, bytes / 1024))} KB` : `${(bytes / 1_048_576).toFixed(1).replace('.', ',')} MB`);
const WHY: Record<Exclude<ChatFile['state'], 'ready'>, string> = {
  plain: 'Para compararla con el catálogo, pídela con la plantilla de la empresa.', old: 'Ya tiene más de 12 horas y Dropi cambia todos los días. Para compararla, pídela otra vez.', lost: 'La hoja no alcanzó a llegar. Pídela otra vez.',
};

/** Una hoja del bot: se descarga, o se mira contra el catálogo ahí mismo. */
function Sheet({ id, file, onOpen, onLeave }: { id: string; file: ChatFile; onOpen: (to: Opening) => void; onLeave: () => void }) {
  const { compare, toImport } = useTalking(), router = useRouter(), { compared, state } = file, left = compared?.groups.reduce((n, g) => n + g.count, 0) ?? 0;
  const aside = compared ? [compared.kept ? `${count(compared.kept)} ya los habías dejado como están` : '', compared.out ? `${count(compared.out)} no los propongo porque están agotados o repetidos` : ''].filter(Boolean) : [];
  return (
    <section aria-label={file.title || file.name} className="rounded-2xl bg-wash p-4 text-sm">
      <div className="flex items-center gap-3">
        <IconFileSpreadsheet size={26} stroke={1.6} className="shrink-0 text-brand" aria-hidden />
        <div className="min-w-0 flex-1"><p className="truncate font-medium text-ink" title={file.name}>{file.name}</p><p className="tnum text-muted">{[file.rows === null ? '' : plural(file.rows, 'producto', 'productos'), file.size ? weight(file.size) : ''].filter(Boolean).join(', ')}</p></div>
        {state === 'lost' ? null : <a href={`/api/admin/assistant/talk/${id}/file`} download aria-label={`Descargar ${file.name}`} title="Descargar" className={buttonClass({ variant: compared ? 'ghost' : 'secondary', size: 'icon' })}><IconDownload size={18} aria-hidden /></a>}
      </div>
      {compared ? (
        <div className="mt-4 border-t border-line pt-3.5">
          <p className="tnum text-base text-ink">{left ? `${plural(left, 'diferencia', 'diferencias')} por decidir` : compared.found > compared.kept ? 'Ya decidiste todo lo que salió' : 'La página está igual que esta hoja'}</p>
          <p className="tnum mt-0.5 text-muted">{compared.same === compared.rows ? `Los ${count(compared.rows)} están igual.` : `${count(compared.same)} de ${count(compared.rows)} están igual.`}{aside.length ? ` ${capital(aside.join(', y '))}.` : ''}</p>
          {left ? <div className="-mx-2 mt-2">{compared.groups.map((g) => <Door key={g.kind} to={{ kind: g.kind, doc: id }} n={g.count} odd={g.odd} onOpen={onOpen} />)}</div> : null}
        </div>
      ) : state === 'ready' ? (
        <div className="mt-3.5 flex flex-wrap gap-2">
          <Button variant="primary" loading={compare.isPending} className="max-sm:w-full" onClick={() => compare.mutate(id)}>{compare.isPending ? 'Comparando' : 'Comparar con el catálogo'}</Button>
          <Button variant="ghost" loading={toImport.isPending} className="max-sm:w-full" onClick={() => toImport.mutate(id, { onSuccess: (job) => { router.push(`/panel/carga?carga=${job.id}`); onLeave(); } })}>Llevar a Carga masiva</Button>
        </div>
      ) : null}
      {state === 'ready' || (compared && state === 'old') ? null : <p className={cx('mt-3', state === 'lost' ? 'text-bad' : 'text-muted')}>{WHY[state]}</p>}
    </section>
  );
}

/** Botones cuando son pocos y cortos; renglones cuando es una lista. Los de mensajes viejos se guardan para no estorbar. */
function Options({ items, now, busy, onPick }: { items: NonNullable<ChatMessage['options']>; now: boolean; busy: boolean; onPick: (option: { id: string; title: string }) => void }) {
  const [seen, setSeen] = useState(false);
  if (!now && !seen) return <button type="button" onClick={() => setSeen(true)} className="rounded text-sm font-medium text-brand hover:underline">Ver {items.length === 1 ? 'la opción' : `las ${items.length} opciones`}</button>;
  if (items.length <= 4 && !items.some((o) => o.detail)) return <div className="flex flex-wrap gap-2">{items.map((o) => <Button key={o.id} disabled={busy} onClick={() => onPick(o)} className="rounded-full! px-4">{o.title}</Button>)}</div>;
  return (
    <ul className="rounded-2xl bg-wash p-1.5 text-sm">
      {items.map((o) => (
        <li key={o.id}><button type="button" disabled={busy} onClick={() => onPick(o)} className="group flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-150 -outline-offset-2 hover:bg-ink/4 disabled:opacity-60">
          <span className="min-w-0 flex-1"><span className="line-clamp-2 font-medium text-ink">{o.title}</span>{o.detail ? <span className="mt-0.5 line-clamp-2 text-muted">{o.detail}</span> : null}</span>
          <IconChevronRight size={17} className="shrink-0 text-muted transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />
        </button></li>
      ))}
    </ul>
  );
}

export const Mine = ({ text }: { text: string }) => <p className="ml-auto w-fit max-w-[85%] rounded-3xl rounded-br-lg bg-brand-wash px-4 py-2.5 text-base whitespace-pre-wrap text-ink [overflow-wrap:anywhere]">{text}</p>;

/** Cuántos quedan de lo que muestra una tarjeta. */
const left = (state: SupplyOverview | undefined, { kind, supplier }: ChatCard) => { const group = state?.groups.find((g) => g.kind === kind); return (supplier ? group?.suppliers.find((s) => s.name === supplier)?.count : group?.count) ?? 0; };
export function Cards({ cards, state, onOpen }: { cards: ChatCard[]; state?: SupplyOverview; onOpen: (to: Opening) => void }) {
  const open = cards.filter((c) => left(state, c));
  return open.length ? <div className="rounded-2xl bg-wash p-1.5 text-sm">{open.map((c) => <Door key={`${c.kind} ${c.supplier ?? ''}`} to={c} n={left(state, c)} odd={c.supplier ? 0 : state?.groups.find((g) => g.kind === c.kind)?.odd} onOpen={onOpen} />)}</div> : null;
}

/** Un mensaje de la conversación. `now`: es lo último que se dijo, así que sus opciones están a la mano. */
export function Message({ message: m, now, busy, state, onPick, onOpen, onLeave }: { message: ChatMessage; now: boolean; busy: boolean; state?: SupplyOverview; onPick: (option: { id: string; title: string }) => void; onOpen: (to: Opening) => void; onLeave: () => void }) {
  if (m.who === 'me') return <Mine text={m.text} />;
  return (
    <div className="space-y-3.5 text-base leading-relaxed">
      {m.news && state?.report ? <Words text={state.pending ? `Comparé ${plural(state.report.rows, 'producto', 'productos')} con Dropi. ${state.pending === 1 ? 'Hay 1 cambio' : `Hay ${count(state.pending)} cambios`} por aprobar:` : 'Comparé la página con Dropi y todo está al día.'} /> : m.text ? <Words text={m.text} /> : null}
      {m.news && state ? <Cards cards={state.groups.map(({ kind }) => ({ kind }))} state={state} onOpen={onOpen} /> : null}
      {m.cards ? <Cards cards={m.cards} state={state} onOpen={onOpen} /> : null}
      {m.file ? <Sheet id={m.id} file={m.file} onOpen={onOpen} onLeave={onLeave} /> : null}
      {m.link ? <a href={m.link.url} target="_blank" rel="noreferrer" className={buttonClass()}>{m.link.title}</a> : null}
      {m.options ? <Options items={m.options} now={now} busy={busy} onPick={onPick} /> : null}
    </div>
  );
}
