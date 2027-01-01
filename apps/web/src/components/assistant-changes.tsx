'use client';
import type { SupplyChange, SupplyKind, SupplyOverview } from '@athenea/contracts';
import { IconX } from '@tabler/icons-react';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { KINDS, say, useDecide, type Changes } from '@/lib/assistant';
import { api, query } from '@/lib/api';
import { count, plural, price } from '@/lib/format';
import { Picker } from './picker';
import { Button, Confirm, cx, Skeleton } from './ui';

const PAGE = 30;
/** De quién es y, si cambió de lugar o de nombre, qué tiene ahora. */
function Detail({ change: { kind, before, after, supplier } }: { change: SupplyChange }) {
  const to = (was: string, now: string) => <><span className="sr-only">Antes: </span>{was} → <span className="sr-only">Ahora: </span><span className="text-ink">{now}</span></>;
  if (kind === 'renamed') return <>Ahora se llama <span className="text-ink">{after.name}</span></>;
  if (kind === 'moved') return before.supplier === after.supplier ? <>{supplier}, {to(before.warehouse ?? 'sin bodega', after.warehouse ?? 'sin bodega')}</> : to(before.supplier ?? '', after.supplier ?? '');
  return <>{supplier}</>;
}

/** Los cambios de una clase, en toda la ventana: se miran y se deciden. Es lo único del asistente que cambia el catálogo. */
export function AssistantChanges({ kind, supplier: only, doc, state, onDone, onBack }: { kind: SupplyKind; supplier?: string; /** Solo lo que salió en esa hoja. */ doc?: string; state: SupplyOverview; onDone: () => void; onBack: () => void }) {
  const [supplier, setSupplier] = useState(only ?? ''), [tab, setTab] = useState<'usual' | 'strange'>(), [sure, setSure] = useState(false), [done, setDone] = useState<{ text: string; batch: string | null }>();
  const { decide, undo } = useDecide(), filters = { kind, supplier: supplier || undefined, doc }, report = state.report?.id, suppliers = state.groups.find((g) => g.kind === kind)?.suppliers ?? [];
  // Con la lista en la clave: si llega otra, se vuelve a mirar antes de decidir
  const page = (strange: boolean) => ({
    queryKey: ['assistant-changes', doc ?? report, kind, supplier, strange], initialPageParam: 1, placeholderData: keepPreviousData,
    queryFn: ({ pageParam }: { pageParam: number }) => api<Changes>(`/admin/assistant/changes${query({ ...filters, odd: String(strange), page: pageParam, pageSize: PAGE })}`), getNextPageParam: (last: Changes, all: Changes[]) => (all.length * PAGE < last.total ? all.length + 1 : undefined),
  });
  const usual = useInfiniteQuery(page(false)), strange = useInfiniteQuery(page(true)), many = (q: typeof usual) => q.data?.pages[0]?.total ?? 0;
  const both = many(usual) > 0 && many(strange) > 0;
  // Si de lo normal no hay nada, lo que se sale de lo normal va de una vez
  const odd = both ? tab === 'strange' : !usual.isPending && many(strange) > 0, list = odd ? strange : usual, total = many(list), items = list.data?.pages.flatMap((p) => p.items) ?? [];

  const run = (approve: boolean) => decide.mutate({ report, approve, ...filters, odd }, {
    onSuccess: ({ count: n, batch }) => { setSure(false); setTab(undefined); if (approve && n) onDone(); setDone({ batch, text: !n ? 'Ya no había nada por decidir.' : approve ? `Listo, ${n === 1 ? 'quedó 1' : `quedaron ${count(n)}`} al día.` : `Listo, ${n === 1 ? 'lo dejé como estaba' : `dejé ${count(n)} como estaban`}. No te vuelvo a preguntar mientras sigan igual.` }); }, onError: () => setSure(false),
  });
  const leave = (id: string) => decide.mutate({ report, doc, approve: false, kind, ids: [id], odd: true });

  if (done) return (
    <div role="status" className="m-auto flex max-w-96 flex-col items-center gap-5 px-6 pb-16 text-center">
      <p className="max-w-72 text-lg leading-snug font-medium text-balance text-ink">{done.text}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {done.batch ? <Button loading={undo.isPending} onClick={() => undo.mutate(done.batch!, { onSuccess: () => setDone({ text: 'Deshecho: volvió a quedar como estaba.', batch: null }) })}>Deshacer</Button> : null}
        {total ? <Button variant="primary" onClick={() => setDone(undefined)}>{odd ? `Ver ${total === 1 ? 'el que falta' : `los ${count(total)} por mirar`}` : `Ver ${total === 1 ? 'el que falta' : `los ${count(total)} que faltan`}`}</Button> : <Button variant="primary" onClick={onBack}>Seguir</Button>}
      </div>
    </div>
  );
  return (
    <section aria-label={total ? say(kind, total) : KINDS[kind].many} className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-4 px-6 pt-1 pb-3">
        <div>
          <h3 className="tnum text-lg leading-snug">{list.isPending ? <Skeleton className="h-6 w-52" /> : total ? say(kind, total) : 'Nada por decidir aquí'}</h3>
          <p className="mt-1 text-muted">{odd ? (kind === 'price' ? 'El precio saltó demasiado. Puede ser un error en Dropi: míralos uno por uno.' : 'El proveedor perdió más de la mitad de lo suyo de una vez. Puede ser un error en Dropi.') : KINDS[kind].does}</p>
        </div>
        {both ? (
          <div role="group" aria-label="Cuáles ver" className="flex rounded-xl bg-ink/5 p-1">
            {([[false, 'Normales', usual], [true, 'Por mirar', strange]] as const).map(([is, label, q]) => (
              <button key={label} type="button" aria-pressed={odd === is} onClick={() => setTab(is ? 'strange' : 'usual')} className={cx('tnum h-8 flex-1 rounded-lg font-medium transition-colors duration-150 pointer-coarse:h-10', odd === is ? 'bg-lift text-ink shadow-button' : 'text-muted hover:text-ink')}>{label} <span className={cx('ml-1', is ? 'text-warn' : 'text-muted')}>{count(many(q))}</span></button>
            ))}
          </div>
        ) : null}
        {suppliers.length > 1 && !only && !doc ? <Picker quiet label="Proveedor" value={supplier} onChange={setSupplier} className="-ml-2" options={[{ value: '', label: 'De todos los proveedores' }, ...suppliers.map((s) => ({ value: s.name, label: s.name, count: s.count }))]} /> : null}
      </div>
      <ul aria-busy={list.isPlaceholderData} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3 [scrollbar-width:thin]">
        {items.map((c) => (
          <li key={c.id} className="group relative flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors duration-150 hover:bg-wash pointer-coarse:pr-13">
            <div className={cx('min-w-0 flex-1', c.after.price === undefined && 'pr-8 pointer-coarse:pr-0')}>
              {c.productId ? <Link href={`/panel/productos/${c.productId}`} className="line-clamp-2 rounded font-medium text-ink hover:text-brand">{c.name}</Link> : <p className="line-clamp-2 font-medium text-ink">{c.name}</p>}
              <p className="mt-0.5 truncate text-muted"><Detail change={c} /></p>
            </div>
            {c.after.price === undefined ? null : <p className="tnum shrink-0 text-right transition-transform duration-200 ease-out group-focus-within:-translate-x-9 group-hover:-translate-x-9 pointer-coarse:transform-none"><span className="sr-only">Ahora: </span><span className="font-medium text-ink">{price(c.after.price)}</span>{kind === 'price' ? <><span className="sr-only"> Antes: </span><span className="mt-0.5 block text-muted line-through decoration-muted/50">{price(c.before.price ?? null)}</span></> : null}</p>}
            <Button variant="ghost" size="icon" aria-label={`Dejar así ${c.name}`} title="Dejar este como está" disabled={decide.isPending} onClick={() => leave(c.id)} className="absolute top-1/2 right-1.5 -translate-y-1/2 text-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"><IconX size={16} /></Button>
          </li>
        ))}
        {list.isPending ? [0, 1, 2, 3, 4].map((i) => <li key={i} className="space-y-2 px-3 py-3"><Skeleton className="h-4 w-3/5" /><Skeleton className="h-3.5 w-1/3" /></li>) : null}
        {list.hasNextPage ? <li className="p-2"><Button variant="ghost" className="w-full" loading={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>Ver más ({count(total - items.length)})</Button></li> : null}
      </ul>
      {total ? (
        <div className="flex gap-2.5 border-t border-line px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <Button variant="primary" className="h-11 flex-1" loading={decide.isPending && !sure} onClick={() => (odd || (kind === 'gone' && total > 50) ? setSure(true) : run(true))}>{total === 1 ? 'Aprobar' : `Aprobar los ${count(total)}`}</Button>
          <Button className="h-11 px-5" disabled={decide.isPending} onClick={() => run(false)}>{total === 1 ? 'Dejarlo así' : 'Dejarlos así'}</Button>
        </div>
      ) : null}
      <Confirm open={sure} title={odd ? `¿Aprobar ${total === 1 ? 'este cambio' : `estos ${count(total)}`}?` : `¿Ocultar ${plural(total, 'producto', 'productos')}?`} action="Sí, aprobar" loading={decide.isPending} onConfirm={() => run(true)} onClose={() => setSure(false)}>{odd ? 'Se salen de lo normal. Si no los revisaste, mejor déjalos así.' : 'Dejan de verse en la página. No se borran, y se puede deshacer.'}</Confirm>
    </section>
  );
}
