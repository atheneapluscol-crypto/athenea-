'use client';
import { IconAlertTriangle, IconBrandWhatsapp, IconChevronDown } from '@tabler/icons-react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { api, query } from '@/lib/api';
import { ago, dateTime } from '@/lib/format';
import { INCOMING, useSave, useUrlState } from '@/lib/hooks';
import type { Counted, RStatus } from '@/lib/types';
import { REFERRAL_STATUS } from './labels';
import { Badge, Button, Confirm, Empty, Failed, Frame, PageHeader, Pagination, Search, SkeletonRows, Tabs, buttonClass, cx } from './ui';

const PAGE_SIZE = 25;
const NEXT: Partial<Record<RStatus, { to: RStatus; label: string }>> = { NEW: { to: 'CONTACTED', label: 'Ya lo contacté' }, CONTACTED: { to: 'JOINED', label: 'Ya vende' } };
const STATUSES = Object.keys(REFERRAL_STATUS) as RStatus[];
const TABS = { NEW: 'Nuevos', CONTACTED: 'Contactados', JOINED: 'Ya venden', DISCARDED: 'No se dieron' };
/** 573001234567 -> 300 123 4567 */
export const phone = (n: string) => n.replace(/^57(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3');
export const Warn = ({ children }: { children: ReactNode }) => <span className="flex items-center gap-1 text-xs text-warn"><IconAlertTriangle size={14} aria-hidden className="shrink-0" />{children}</span>;
/** El chat con alguien, con el saludo ya escrito. */
export const Chat = ({ to, name, text }: { to: string; name: string; text: string }) => <a href={`https://wa.me/${to}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className={buttonClass({ size: 'sm' })}><IconBrandWhatsapp size={16} />Escribir a {name.split(' ')[0]}</a>;

interface Person { id: string; name: string; phone: string; status: RStatus; createdAt: string }
interface Look<T> {
  title: string; description: string; /** De dónde salen, y cómo se guardan en memoria. */ path: string; cache: string;
  /** "referido", para decir "Ningún referido coincide". */ one: string; search: string; empty: ReactNode;
  /** Bajo el nombre, en la columna del medio y al abrir la fila. */ under: (person: T) => string; middle: (person: T) => ReactNode; details: (person: T) => ReactNode;
}

/** Personas que quieren vender y en qué va cada una: los aspirantes y los referidos se atienden igual. */
export function People<T extends Person>({ title, description, path, cache, one, search, empty, under, middle, details }: Look<T>) {
  const [params, set] = useUrlState();
  const status = params.get('estado') ?? '', q = params.get('q') ?? '', page = Number(params.get('page')) || 1;
  const url = `${path}${query({ status, q, page, pageSize: PAGE_SIZE })}`;
  const { data, error, isPending, isPlaceholderData, refetch } = useQuery({ queryKey: [cache, url], queryFn: () => api<Counted<T, RStatus>>(url), placeholderData: keepPreviousData, refetchInterval: INCOMING });
  const [open, setOpen] = useState<string>();
  const [removing, setRemoving] = useState<T>();
  const refresh = [cache, 'dashboard'], Name = one[0]!.toUpperCase() + one.slice(1);
  const change = useSave(({ id, to }: { id: string; to: RStatus }) => api(`${path}/${id}`, { method: 'PATCH', body: { status: to } }), { refresh, done: 'Estado actualizado' });
  const remove = useSave((r: T) => api(`${path}/${r.id}`, { method: 'DELETE' }), { refresh, done: `${Name} eliminado`, onSuccess: () => setRemoving(undefined) });
  const counts = data?.counts;
  return (
    <>
      <PageHeader title={title} description={description} />
      <Frame>
        <Tabs value={status} onChange={(estado) => set({ estado })} items={[{ value: '', label: 'Todos', count: counts && Object.values(counts).reduce((a, b) => a + b, 0) }, ...STATUSES.map((s) => ({ value: s, label: TABS[s], count: counts?.[s] }))]} />
        <div className="border-b border-line p-3"><Search value={q} onSearch={(v) => set({ q: v })} placeholder={search} className="max-w-md" /></div>
        {error ? <Failed error={error} retry={() => void refetch()} /> : isPending ? <SkeletonRows /> : data.items.length ? (
          <ul className={cx('divide-y divide-line transition-opacity duration-150', isPlaceholderData && 'opacity-60')}>
            {data.items.map((r) => {
              const next = NEXT[r.status], expanded = open === r.id, busy = change.isPending && change.variables.id === r.id;
              return (
                <li key={r.id}>
                  <div className={cx('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_7.5rem_7.5rem_8.5rem]', expanded && 'bg-wash')}>
                    <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? undefined : r.id)} className="flex min-w-0 items-center gap-2.5 rounded text-left">
                      <IconChevronDown size={16} className={cx('shrink-0 text-muted transition-transform duration-150', !expanded && '-rotate-90')} aria-hidden />
                      <span className="min-w-0"><span className="block truncate font-medium text-ink">{r.name}</span><span className="tnum block truncate text-xs text-muted">{under(r)}</span></span>
                    </button>
                    <span className="min-w-0 max-md:order-last max-md:col-span-2 max-md:pl-6.5">{middle(r)}</span>
                    <time dateTime={r.createdAt} title={dateTime(r.createdAt)} className="text-muted max-md:hidden">{ago(r.createdAt)}</time>
                    <span className="max-md:justify-self-end"><Badge tone={REFERRAL_STATUS[r.status].tone}>{REFERRAL_STATUS[r.status].label}</Badge></span>
                    <span className="flex justify-end max-md:order-last max-md:col-span-2">{next ? <Button size="sm" variant={r.status === 'NEW' ? 'primary' : 'secondary'} loading={busy} onClick={() => change.mutate({ id: r.id, to: next.to })}>{next.label}</Button> : null}</span>
                  </div>
                  {expanded ? (
                    <div className="grid gap-5 border-t border-line bg-wash px-4 py-4 md:grid-cols-[minmax(0,1fr)_15rem] md:pl-10.5">
                      <div className="space-y-3">{details(r)}</div>
                      <div>
                        <p className="mb-2 text-muted">¿Cómo va?</p>
                        <div className="flex flex-wrap gap-1.5">{STATUSES.map((s) => <Button key={s} size="sm" aria-pressed={s === r.status} disabled={busy} className={s === r.status ? 'border-brand! text-brand!' : undefined} onClick={() => { if (s !== r.status) change.mutate({ id: r.id, to: s }); }}>{REFERRAL_STATUS[s].label}</Button>)}</div>
                        <Button size="sm" variant="danger" className="mt-3" onClick={() => setRemoving(r)}>Eliminar</Button>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : q || status ? <Empty title={`Ningún ${one} coincide`} action={<Button onClick={() => set({ q: '', estado: '' })}>Quitar filtros</Button>}>Prueba con el nombre o el teléfono.</Empty> : <Empty title={`Aún no hay ${one}s`}>{empty}</Empty>}
        {data ? <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPage={(p) => set({ page: p })} /> : null}
      </Frame>
      <Confirm open={!!removing} title={`¿Eliminar a ${removing?.name ?? ''}?`} action="Eliminar" loading={remove.isPending} onClose={() => setRemoving(undefined)} onConfirm={() => { if (removing) remove.mutate(removing); }}>Se borran todos sus datos. Hazlo si la persona pide que la quites. No se puede recuperar.</Confirm>
    </>
  );
}
