'use client';
import type { HistoryAction, HistoryChange, HistoryItem, HistoryKind, Person } from '@athenea/contracts';
import { IconArrowRight } from '@tabler/icons-react';
import { useInfiniteQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { api, query } from '@/lib/api';
import { sentenceCase } from '@/lib/copy';
import { dateTime, pastDay, plural, timeOfDay } from '@/lib/format';
import { INCOMING } from '@/lib/hooks';
import { optionLabel } from '@/lib/product';
import { More } from './more';
import { Picker } from './picker';
import { Face } from './together';
import { Empty, Failed, Frame, SkeletonRows } from './ui';

const VERB: Record<HistoryAction, string> = { created: 'creó', edited: 'cambió', deleted: 'eliminó', reviewed: 'revisó', unreviewed: 'quitó la marca de revisado a', ordered: 'cambió el orden de', imported: 'cargó', code: 'dio otro código a', approved: 'aprobó', undone: 'deshizo' };
/** Cómo se nombra cada cosa y dónde se abre. */
const NOUN: Record<HistoryKind, [one: string, href?: (id: string) => string]> = {
  product: ['', (id) => `/panel/productos/${id}`], products: [''], category: ['la categoría', (id) => `/panel/categorias/${id}`], course: ['la capacitación', (id) => `/panel/capacitaciones/${id}`], lesson: ['la lección'],
  live: ['la sesión', () => '/panel/sesiones'], task: ['el pendiente', () => '/panel/sesiones'], referral: ['al referido', () => '/panel/referidos'], applicant: ['al aspirante', () => '/panel/aspirantes'], person: [''], import: ['el archivo', () => '/panel/carga'], supply: [''],
};
const ORDERED: Partial<Record<HistoryKind, string>> = { category: 'las categorías', course: 'las capacitaciones' };
const DELETED = 'eliminado después';

/** Qué cambió cada persona, con el antes y el después. */
export function History({ people, person, onPerson }: { people: Person[]; person: string; onPerson: (id: string) => void }) {
  const list = useInfiniteQuery({
    queryKey: ['history', person], initialPageParam: '', refetchInterval: INCOMING,
    queryFn: ({ pageParam }) => api<{ items: HistoryItem[]; next: string | null }>(`/admin/history${query({ person, before: pageParam })}`), getNextPageParam: (last) => last.next ?? undefined,
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [], days = [...Map.groupBy(items, (i) => pastDay(i.at))], known = new Map(people.map((p) => [p.id, p]));
  return (
    <section id="cambios" aria-labelledby="titulo-cambios" className="scroll-mt-6">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 id="titulo-cambios" className="text-base">Cambios</h2>
        <Picker quiet align="right" label="De quién" value={person} onChange={onPerson} options={[{ value: '', label: 'De todos' }, ...people.map((p) => ({ value: p.id, label: p.name }))]} />
      </div>
      <Frame>
        {list.error && !items.length ? <Failed error={list.error} retry={() => void list.refetch()} /> : list.isPending ? <SkeletonRows rows={5} /> : days.length ? days.map(([day, all]) => (
          <section key={day} aria-label={day} className="border-line not-first:border-t">
            <h3 className="border-b border-line bg-wash px-4 py-2 text-xs font-medium text-muted">{day}</h3>
            <ul className="divide-y divide-line">{all.map((i) => <Row key={i.id} item={i} who={known.get(i.person.id)} />)}</ul>
          </section>
        )) : <Empty title="Aún no hay cambios">Lo que cada persona cree, edite, revise o elimine en el panel aparecerá aquí, con lo que había antes.</Empty>}
      </Frame>
      <More list={list} />
    </section>
  );
}

/** Al crear o borrar algo se listan todos sus datos: bastan los primeros, y el resto a pedido. */
const FEW = 4;
function Row({ item: { at, person, action, kind, subjectId, subject, changes }, who }: { item: HistoryItem; who?: Person }) {
  const [all, setAll] = useState(false);
  const [noun, href] = NOUN[kind], shown = all ? changes : changes.slice(0, action === 'edited' ? 6 : action === 'imported' ? FEW : 0), rest = changes.length - shown.length;
  const name = kind === 'supply' ? plural(Number(subject), 'cambio de Dropi', 'cambios de Dropi') : kind === 'products' ? plural(Number(subject), 'producto', 'productos') : sentenceCase(subject) || (kind === 'referral' || kind === 'applicant' ? DELETED : '');
  const strong = 'font-medium text-ink [overflow-wrap:anywhere]';
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3 px-4 py-3">
      <Face peer={who ?? { ...person, color: 9, photo: null }} className="size-7 text-[0.6875rem]" />
      <div className="min-w-0 self-center">
        <p className="text-text"><span className="font-medium text-ink">{person.name}</span> {VERB[action]} {action === 'ordered' ? <>{name ? <>las lecciones de <span className={strong}>{name}</span></> : ORDERED[kind]}</> : <>{noun ? `${noun} ` : ''}{subjectId && href && action !== 'deleted' ? <Link href={href(subjectId)} className={`${strong} hover:text-brand`}>{name}</Link> : <span className={strong}>{name}</span>}</>}</p>
        {shown.length ? <dl className="mt-1.5 space-y-1.5">{shown.map((c) => <Change key={`${c.field} ${c.of}`} change={c} />)}</dl> : null}
        {rest > 0 || all ? <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="mt-1 rounded text-xs font-medium text-brand hover:underline pointer-coarse:py-2">{all ? 'Ver menos' : action === 'deleted' ? 'Ver lo que tenía' : action === 'created' ? 'Ver los datos' : `Ver ${rest} más`}</button> : null}
      </div>
      <time dateTime={at} title={dateTime(at)} className="tnum pt-1 text-xs text-muted">{timeOfDay(at)}</time>
    </li>
  );
}

const Change = ({ change: { field, of, from, to } }: { change: HistoryChange }) => {
  const option = of && !/^único$/i.test(of) ? ` de ${optionLabel(of)}` : '';
  return (
    <div className="grid gap-x-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
      <dt className="text-muted [overflow-wrap:anywhere]">{field}{option}</dt>
      <dd className="tnum min-w-0 [overflow-wrap:anywhere]">
        {from ? <span className={to ? 'text-muted' : 'text-muted line-through'}><span className="sr-only">Antes: </span>{from}</span> : null}
        {from && to ? <IconArrowRight size={14} aria-hidden className="mx-1.5 inline text-muted" /> : null}
        {to ? <span className="text-ink"><span className="sr-only">{from ? 'Ahora: ' : ''}</span>{to}</span> : <span className="sr-only">Se quitó</span>}
      </dd>
    </div>
  );
};
