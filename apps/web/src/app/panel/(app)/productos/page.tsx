'use client';
import { IconCheck, IconListCheck, IconPhotoPlus, IconPlus, IconX } from '@tabler/icons-react';
import Link from 'next/link';
import { memo, useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { ISSUES, PRODUCT_STATUS, SORTS, STATUSES } from '@/components/labels';
import { More } from '@/components/more';
import { Faces } from '@/components/together';
import { Picker } from '@/components/picker';
import { Button, Empty, Failed, LinkButton, FAR, Search, Skeleton, cx } from '@/components/ui';
import { api, query } from '@/lib/api';
import { sentenceCase } from '@/lib/copy';
import { count, plural, priceRange } from '@/lib/format';
import { useCategories, useDashboard, useSave, useUrlState } from '@/lib/hooks';
import { small } from '@/lib/picture';
import { productName } from '@/lib/product';
import { useProductHref, useProductList } from '@/lib/product-list';
import { useThere } from '@/lib/together';
import { descendants, flatten, type TreeItem } from '@/lib/tree';
import type { ProductRow } from '@/lib/types';

const GRID = 'grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6';
const LINE = 'h-9 px-2.5 text-text hover:bg-canvas aria-pressed:bg-ink aria-pressed:px-3.5 aria-pressed:text-sheet';
/** Qué producto se abrió y a qué altura estaba, para volver al mismo punto. No sirve cuánto se había bajado: lo que no está a la vista no tiene su alto real. */
let left = { search: '', id: '', top: 0 };

export default function Products() {
  const [, set] = useUrlState();
  const href = useProductHref();
  const list = useProductList(), { items, counts, total, filters, error, refetch, isPending, isPlaceholderData } = list;
  const products = useDashboard().data?.products, pending = products?.noReview ?? 0, all = products ? products.DRAFT + products.ACTIVE : 0;
  const [picking, setPicking] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const key = JSON.stringify(filters), ready = items.length > 0;
  // Nunca se edita en lote algo que ya no está a la vista
  useEffect(() => setSelected(new Set()), [key]);
  useLayoutEffect(() => {
    const { search, id, top } = left, back = () => { const tile = document.getElementById(id); if (tile) window.scrollBy(0, tile.getBoundingClientRect().top - top); };
    left = { search: '', id: '', top: 0 };
    if (!ready || !id || search !== window.location.search) return;
    // Otra vez cuando los de alrededor ya tomaron su alto
    back(); requestAnimationFrame(() => requestAnimationFrame(back));
  }, [ready]);

  const toggle = useCallback((id: string) => setSelected((s) => { const next = new Set(s); if (!next.delete(id)) next.add(id); return next; }), []);
  const stop = () => { setPicking(false); setSelected(new Set()); };
  const filtered = Boolean(filters.q || filters.category || filters.issue);
  const clear = () => set({ q: '', categoria: '', falta: '', orden: '', estado: '' });
  return (
    <>
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl tracking-[-0.015em]">Productos</h1>
        <Search value={filters.q} onSearch={(q) => set({ q })} placeholder="Buscar por nombre o SKU" className="w-full max-md:order-last md:w-72" />
        <LinkButton href="/panel/productos/nuevo"><IconPlus size={16} aria-hidden /><span>Nuevo<span className="max-sm:sr-only"> producto</span></span></LinkButton>
        {pending ? <LinkButton href={`/panel/productos/revisar${query({ categoria: filters.category })}`} variant="primary">Revisar</LinkButton> : null}
      </header>

      {pending ? <Progress done={all - pending} all={all} /> : null}
      <div className="mt-5 flex flex-wrap items-end gap-x-6 border-b border-line">
        <div role="group" aria-label="Estado" className="-mb-px flex gap-5 overflow-x-auto [scrollbar-width:none]">
          {STATUSES.map((s) => (
            <button key={s.value} type="button" aria-pressed={filters.status === s.value} onClick={() => set({ estado: s.value })} className="flex h-10 items-center gap-1.5 border-b-2 border-transparent font-medium whitespace-nowrap text-muted -outline-offset-2 transition-colors duration-150 hover:text-ink aria-pressed:border-ink aria-pressed:text-ink">
              {s.label}{counts ? <span className="tnum text-xs font-normal text-muted">{count(s.value ? counts[s.value] : counts.DRAFT + counts.ACTIVE + counts.ARCHIVED)}</span> : null}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center py-1 max-sm:-ml-2.5 max-sm:w-full">
          <Picker quiet label="Qué le falta" placeholder="Qué le falta" value={filters.issue} options={ISSUES} onChange={(falta) => set({ falta })} />
          <Picker quiet label="Ordenar" placeholder="Ordenar" align="right" value={filters.sort} options={SORTS} onChange={(orden) => set({ orden })} />
          <Button variant="ghost" className="max-sm:ml-auto max-sm:px-2.5" aria-pressed={picking} onClick={() => (picking ? stop() : setPicking(true))}><IconListCheck size={17} aria-hidden />{picking ? 'Listo' : 'Seleccionar'}</Button>
        </div>
      </div>
      <Lines value={filters.category} onChange={(categoria) => set({ categoria })} />

      <div className="mt-5">
        {error && !ready ? <Failed error={error} retry={() => void refetch()} /> : isPending ? (
          <div role="status" aria-label="Cargando" className={GRID}>{Array.from({ length: 12 }, (_, i) => <div key={i}><Skeleton className="aspect-square rounded-xl" /><Skeleton className="mt-3 h-4 w-4/5" /><Skeleton className="mt-2 h-4 w-1/2" /></div>)}</div>
        ) : ready ? (
          <ul className={cx(GRID, 'transition-opacity duration-150', isPlaceholderData && 'opacity-60')}>
            {items.map((p) => <Tile key={p.id} product={p} href={href(p.id)} picking={picking} chosen={selected.has(p.id)} onToggle={toggle} />)}
          </ul>
        ) : filters.status === 'DRAFT' && !filtered ? <Empty title="No hay borradores" action={<LinkButton href="/panel/productos">Ver todo el catálogo</LinkButton>}>Lo que guardes sin publicar aparecerá aquí.</Empty>
          : filters.issue === 'no_review' && !filters.q && !filters.status ? <Empty title="Ya están todos revisados" action={<LinkButton href="/panel/productos">Ver todo el catálogo</LinkButton>}>Lo nuevo que se cree o se suba volverá a aparecer aquí.</Empty>
          : filtered || filters.status ? <Empty title="Nada coincide con estos filtros" action={<Button onClick={clear}>Quitar filtros</Button>}>Prueba con otra palabra o categoría.</Empty>
          : <Empty title="Todavía no hay productos" action={<LinkButton href="/panel/carga" variant="primary">Subir un Excel</LinkButton>}>Súbelos todos de una vez con la plantilla, o crea el primero a mano.</Empty>}
        <More list={list} />
        {list.isFetchingNextPage ? <p role="status" className="py-6 text-center text-muted">Cargando más…</p> : null}
      </div>
      {picking ? <Bulk ids={items.flatMap((p) => (selected.has(p.id) ? [p.id] : []))} shown={items.length} total={total} all={() => setSelected(new Set(items.map((p) => p.id)))} none={() => setSelected(new Set())} done={stop} /> : null}
    </>
  );
}

/** Cuánto va de la revisión, entre todos. */
const Progress = ({ done, all }: { done: number; all: number }) => (
  <div className="mt-4 flex items-center gap-3">
    <p className="tnum shrink-0 text-muted"><span className="font-medium text-ink">{count(done)}</span> de {count(all)} revisados</p>
    <span aria-hidden className="h-1.5 w-full max-w-72 overflow-hidden rounded-full bg-ink/8"><span className="block h-full rounded-full bg-ok transition-[width] duration-300" style={{ width: `${(done / all) * 100}%` }} /></span>
  </div>
);

/** Las líneas del negocio y, dentro de una, sus categorías. Las vacías no se ofrecen. */
function Lines({ value, onChange }: { value: string; onChange: (slug: string) => void }) {
  const { data = [] } = useCategories();
  const tree = flatten(data).filter((t) => t.total > 0 || t.category.slug === value);
  const chosen = data.find((c) => c.slug === value);
  const root = chosen && tree.find((t) => t.depth === 0 && descendants(data, t.category.id).has(chosen.id));
  const below = root ? descendants(data, root.category.id) : undefined;
  const inside = tree.filter((t) => t.depth > 0 && below?.has(t.category.id));
  const pill = (t: TreeItem, on: boolean, small?: boolean) => (
    <button key={t.category.id} type="button" aria-pressed={on} onClick={() => onChange(t.category.slug)} className={cx('inline-flex shrink-0 items-center gap-1 rounded-full font-medium whitespace-nowrap transition-colors duration-150 pointer-coarse:h-10', small ? 'h-8 px-2.5 text-muted hover:text-ink aria-pressed:bg-brand-wash aria-pressed:text-brand' : LINE)}>
      {sentenceCase(t.category.name)}<span className="tnum text-xs font-normal opacity-75">{count(t.total)}</span>
    </button>
  );
  const row = 'flex max-md:-mx-5 max-md:overflow-x-auto max-md:px-5 md:flex-wrap [scrollbar-width:none]';
  return (
    <nav aria-label="Categorías" className="mt-4 space-y-2">
      <div className={row}>
        <button type="button" aria-pressed={!value} onClick={() => onChange('')} className={cx('shrink-0 rounded-full font-medium transition-colors duration-150 pointer-coarse:h-10', LINE)}>Todo</button>
        {tree.filter((t) => t.depth === 0).map((t) => pill(t, t === root))}
      </div>
      {inside.length ? <div className={cx(row, 'md:-ml-2.5')}>{inside.map((t) => pill(t, t.category.slug === value, true))}</div> : null}
    </nav>
  );
}

/** Con `memo`: marcar uno no vuelve a calcular los miles que ya se cargaron. */
const Tile = memo(function Tile({ product: p, href, picking, chosen, onToggle }: { product: ProductRow; href: string; picking: boolean; chosen: boolean; onToggle: (id: string) => void }) {
  const [broken, setBroken] = useState(false);
  const { title, detail } = productName(p.name), there = useThere(`/panel/productos/${p.id}`);
  const src = p.imageUrls[0];
  // Lo normal es estar publicado: solo se marca lo que se sale de ahí
  const flag = p.status === 'ACTIVE' ? null : PRODUCT_STATUS[p.status];
  const body = (
    <>
      <span className={cx('relative block aspect-square overflow-hidden rounded-xl bg-canvas transition-shadow duration-150', chosen ? 'shadow-[0_0_0_3px_var(--color-brand)]' : 'group-hover:shadow-[0_0_0_2px_var(--color-ink)]')}>
        {src && !broken ? <img src={small(src, 320)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(true)} className={cx('size-full object-cover', p.status === 'ARCHIVED' && 'opacity-45 grayscale')} />
          : <span className="flex size-full flex-col items-center justify-center gap-1.5 text-muted"><IconPhotoPlus size={24} stroke={1.5} aria-hidden />{src ? 'La foto no abre' : 'Falta la foto'}</span>}
        {flag ? <span className={cx('absolute bottom-2 left-2 rounded-full px-2.5 py-0.5 text-xs font-medium', p.status === 'DRAFT' ? 'bg-warn-wash text-warn' : 'bg-sheet text-muted')}>{flag.label}</span> : null}
        {there.length && !picking ? <span className="absolute top-2 right-2"><Faces people={there} size="size-7 text-[0.6875rem]" /></span> : null}
        {picking ? <span aria-hidden className={cx('absolute top-2 right-2 grid size-6 place-items-center rounded-full border-2 transition-colors duration-150', chosen ? 'border-brand bg-brand text-sheet' : 'border-white bg-ink/35 text-transparent')}><IconCheck size={15} stroke={3} /></span> : null}
      </span>
      <span className="mt-2.5 line-clamp-2 font-medium text-pretty text-ink [overflow-wrap:anywhere]">{title}{detail ? <span className="font-normal text-muted"> {detail}</span> : null}</span>
      <span className="tnum mt-0.5 flex flex-wrap gap-x-2"><span className={p.minPrice === null ? 'text-muted' : 'text-ink'}>{priceRange(p.minPrice, p.maxPrice)}</span>{p.variantCount > 1 ? <span className="text-muted">{p.variantCount} opciones</span> : null}{p.reviewedAt ? <span title={`Revisado por ${p.reviewedBy}`} className="ml-auto text-ok"><IconCheck size={17} aria-hidden /><span className="sr-only">Revisado</span></span> : null}</span>
    </>
  );
  return (
    <li id={p.id} className={cx('group relative min-w-0 [contain-intrinsic-height:auto_17rem]', FAR)}>
      <Link href={href} title={p.name} aria-label={`Editar ${p.name}`} inert={picking} onClick={(e) => { left = { search: window.location.search, id: p.id, top: e.currentTarget.parentElement!.getBoundingClientRect().top }; }} className="block w-full rounded-xl text-left">{body}</Link>
      {/* Encima, y no en vez del enlace: así entrar y salir de la selección no vuelve a armar cada producto */}
      {picking ? <button type="button" role="checkbox" aria-checked={chosen} aria-label={`Seleccionar ${p.name}`} onClick={() => onToggle(p.id)} className="absolute inset-0 rounded-xl" /> : null}
    </li>
  );
});

function Bulk({ ids, shown, total, all, none, done }: { ids: string[]; shown: number; total: number; all: () => void; none: () => void; done: () => void }) {
  const [percent, setPercent] = useState('');
  const categories = useCategories();
  const patch = useSave((body: object) => api<{ updated: number }>('/admin/catalog/products', { method: 'PATCH', body: { ids, ...body } }), { done: 'Productos actualizados', refresh: ['products', 'product', 'dashboard', 'categories'], onSuccess: done });
  const change = Number(percent.replace(',', '.'));
  const valid = percent !== '' && Number.isFinite(change) && change !== 0 && change >= -90 && change <= 500;
  const off = !ids.length || patch.isPending;
  return (
    <div role="group" aria-label="Acciones para los seleccionados" className="sticky bottom-3 z-20 mx-auto mt-6 flex w-fit max-w-full flex-wrap items-center gap-x-2 gap-y-1.5 rounded-2xl border border-line bg-sheet p-2 shadow-float">
      <Button variant="ghost" size="icon" aria-label="Salir de la selección" onClick={done}><IconX size={17} /></Button>
      <span className="tnum font-medium text-ink" role="status">{ids.length ? plural(ids.length, 'seleccionado', 'seleccionados') : 'Toca los que quieras cambiar'}</span>
      <Button variant="ghost" size="sm" className="text-brand! max-sm:ml-auto" onClick={ids.length === shown ? none : all}>{ids.length === shown ? 'Ninguno' : shown < total ? `Los ${count(shown)} a la vista` : `Todos (${count(shown)})`}</Button>
      <Picker label="Cambiar estado" placeholder="Estado" className="w-32" disabled={off} value="" options={STATUSES.filter((s) => s.value).map((s) => ({ value: s.value, label: PRODUCT_STATUS[s.value as keyof typeof PRODUCT_STATUS].label }))} onChange={(status) => patch.mutate({ status })} />
      <Picker label="Mover a categoría" placeholder="Mover a…" className="w-36" disabled={off} value="" options={flatten(categories.data ?? []).map(({ category: c, depth, path }) => ({ value: c.id, depth, label: sentenceCase(c.name), full: path.split(' › ').map(sentenceCase).join(' › ') }))} onChange={(categoryId) => patch.mutate({ categoryId })} />
      <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); if (valid && !off) patch.mutate({ priceChangePercent: change }); }}>
        <label className="flex items-center gap-1.5">Precio <input value={percent} onChange={(e) => setPercent(e.target.value)} placeholder="+10" className="field tnum h-9 w-16 text-right pointer-coarse:h-11" /> %</label>
        <Button type="submit" disabled={!valid || off} loading={patch.isPending}>Aplicar</Button>
      </form>
    </div>
  );
}
