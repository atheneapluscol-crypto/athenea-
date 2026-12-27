'use client';
import { IconChevronRight, IconPlus, IconX } from '@tabler/icons-react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PRODUCT_STATUS } from '@/components/labels';
import { Badge, Button, Checkbox, Empty, Failed, Frame, LinkButton, PageHeader, Pagination, Search, Select, SkeletonRows, Tabs, Thumb, cx } from '@/components/ui';
import { api, query } from '@/lib/api';
import { plural, priceRange } from '@/lib/format';
import { useCategories, useSave, useUrlState } from '@/lib/hooks';
import { flatten } from '@/lib/tree';
import type { Counted, PStatus, ProductRow } from '@/lib/types';

const PAGE_SIZE = 25;
const GRID = 'grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-4 md:grid-cols-[1.25rem_minmax(0,2.2fr)_minmax(0,1.1fr)_minmax(0,1.1fr)_7.5rem_6.5rem]';

export default function Products() {
  const [params, set] = useUrlState();
  const status = params.get('estado') ?? '';
  const page = Number(params.get('page')) || 1;
  const filters = { q: params.get('q') ?? '', category: params.get('categoria') ?? '', issue: params.get('falta') ?? '', sort: params.get('orden') ?? '' };
  const url = `/admin/catalog/products${query({ ...filters, status, page, pageSize: PAGE_SIZE })}`;
  const { data, error, isPending, isPlaceholderData, refetch } = useQuery({ queryKey: ['products', url], queryFn: () => api<Counted<ProductRow, PStatus>>(url), placeholderData: keepPreviousData });
  const categories = useCategories();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Nunca se edita en lote algo que ya no está a la vista
  useEffect(() => setSelected(new Set()), [url]);

  const items = data?.items ?? [];
  const counts = data?.counts;
  const toggle = (id: string) => setSelected((s) => { const next = new Set(s); if (!next.delete(id)) next.add(id); return next; });
  const filtered = Object.values(filters).some(Boolean);
  return (
    <>
      <PageHeader title="Productos" description="Revisa, corrige y publica. Lo que está por revisar no se ve en la página.">
        <LinkButton href="/panel/productos/nuevo"><IconPlus size={16} />Nuevo producto</LinkButton>
        {counts?.DRAFT ? <LinkButton href={`/panel/productos/revisar${query({ categoria: filters.category })}`} variant="primary">Revisar uno por uno</LinkButton> : null}
      </PageHeader>
      <Frame>
        <Tabs value={status} onChange={(estado) => set({ estado })} items={[
          { value: '', label: 'Todos', count: counts && counts.DRAFT + counts.ACTIVE + counts.ARCHIVED },
          { value: 'DRAFT', label: 'Por revisar', count: counts?.DRAFT }, { value: 'ACTIVE', label: 'Publicados', count: counts?.ACTIVE }, { value: 'ARCHIVED', label: 'Archivados', count: counts?.ARCHIVED },
        ]} />
        <div className="grid gap-2 border-b border-line p-3 sm:grid-cols-3 lg:grid-cols-[minmax(14rem,1fr)_13rem_10rem_10.5rem]">
          <Search value={filters.q} onSearch={(q) => set({ q })} placeholder="Buscar por nombre o SKU" className="sm:col-span-3 lg:col-span-1" />
          <Select aria-label="Categoría" value={filters.category} onChange={(e) => set({ categoria: e.target.value })}>
            <option value="">Todas las categorías</option>
            {flatten(categories.data ?? []).map(({ category: c, depth }) => <option key={c.id} value={c.slug}>{'\u2003'.repeat(depth)}{c.name}</option>)}
          </Select>
          <Select aria-label="Falta información" value={filters.issue} onChange={(e) => set({ falta: e.target.value })}>
            <option value="">Qué le falta</option><option value="no_image">Sin imagen</option><option value="no_price">Sin precio</option>
          </Select>
          <Select aria-label="Ordenar" value={filters.sort} onChange={(e) => set({ orden: e.target.value })}>
            <option value="">Orden del catálogo</option><option value="newest">Más nuevos</option><option value="name">Nombre</option><option value="price_asc">Menor precio</option><option value="price_desc">Mayor precio</option>
          </Select>
        </div>
        {selected.size ? <BulkBar ids={[...selected]} clear={() => setSelected(new Set())} /> : (
          <div className={cx(GRID, 'h-11 border-b border-line bg-wash px-4 text-xs text-muted')}>
            <Checkbox aria-label="Seleccionar toda la página" checked={false} disabled={!items.length} onChange={() => setSelected(new Set(items.map((i) => i.id)))} />
            <span>Producto</span><span className="max-md:hidden">Categoría</span><span className="max-md:hidden">Precio</span><span className="max-md:hidden">Estado</span><span />
          </div>
        )}
        {error ? <Failed error={error} retry={() => void refetch()} /> : isPending ? <SkeletonRows /> : items.length ? (
          <ul className={cx('divide-y divide-line transition-opacity duration-150', isPlaceholderData && 'opacity-60')}>
            {items.map((p) => (
              <li key={p.id} className={cx(GRID, 'px-4 py-2.5 transition-colors duration-150', selected.has(p.id) ? 'bg-brand-wash' : 'hover:bg-wash')}>
                <Checkbox aria-label={`Seleccionar ${p.name}`} checked={selected.has(p.id)} onChange={() => toggle(p.id)} />
                <div className="flex min-w-0 items-center gap-3">
                  <Thumb src={p.imageUrls[0]} className="size-10" />
                  <div className="min-w-0">
                    <Link href={`/panel/productos/${p.id}`} className="line-clamp-2 font-medium text-ink hover:text-brand md:line-clamp-1" title={p.name}>{p.name}</Link>
                    <span className="block truncate text-xs text-muted max-md:hidden">{p.sku}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 md:hidden"><Badge tone={PRODUCT_STATUS[p.status].tone}>{PRODUCT_STATUS[p.status].label}</Badge><span className="tnum text-xs">{priceRange(p.minPrice, p.maxPrice)}</span></span>
                  </div>
                </div>
                <span className="truncate max-md:hidden">{p.category.name}</span>
                <span className="tnum max-md:hidden"><span className={cx('block', p.minPrice === null ? 'text-muted' : 'text-ink')}>{priceRange(p.minPrice, p.maxPrice)}</span>{p.variantCount > 1 ? <span className="block text-xs text-muted">{p.variantCount} opciones</span> : null}</span>
                <span className="max-md:hidden"><Badge tone={PRODUCT_STATUS[p.status].tone}>{PRODUCT_STATUS[p.status].label}</Badge></span>
                <LinkButton href={`/panel/productos/${p.id}`} size="sm" variant={p.status === 'DRAFT' ? 'primary' : 'secondary'} aria-label={`${p.status === 'DRAFT' ? 'Revisar' : 'Editar'} ${p.name}`}>{p.status === 'DRAFT' ? 'Revisar' : 'Editar'}<IconChevronRight size={14} className="max-sm:hidden" /></LinkButton>
              </li>
            ))}
          </ul>
        ) : filtered || status ? <Empty title="Nada coincide con estos filtros" action={<Button onClick={() => set({ q: '', categoria: '', falta: '', orden: '', estado: '' })}>Quitar filtros</Button>}>Prueba con otra palabra o categoría.</Empty>
          : <Empty title="Todavía no hay productos" action={<LinkButton href="/panel/carga" variant="primary">Subir un Excel</LinkButton>}>Súbelos todos de una vez con la plantilla, o crea el primero a mano.</Empty>}
        {data ? <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPage={(p) => { set({ page: p }); window.scrollTo({ top: 0 }); }} /> : null}
      </Frame>
    </>
  );
}

function BulkBar({ ids, clear }: { ids: string[]; clear: () => void }) {
  const [percent, setPercent] = useState('');
  const categories = useCategories();
  const patch = useSave((body: object) => api<{ updated: number }>('/admin/catalog/products', { method: 'PATCH', body: { ids, ...body } }), { done: 'Productos actualizados', refresh: ['products', 'dashboard', 'categories'], onSuccess: clear });
  const change = Number(percent.replace(',', '.'));
  const valid = percent !== '' && Number.isFinite(change) && change !== 0 && change >= -90 && change <= 500;
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-2 border-b border-line bg-brand-wash px-4 py-1.5" role="group" aria-label="Acciones para los seleccionados">
      <Button variant="ghost" size="sm" onClick={clear} className="-ml-3"><IconX size={15} />{plural(ids.length, 'seleccionado', 'seleccionados')}</Button>
      <Select aria-label="Cambiar estado" value="" disabled={patch.isPending} onChange={(e) => patch.mutate({ status: e.target.value })} className="h-8 py-0" wrapperClass="w-38">
        <option value="" disabled>Cambiar estado</option>{Object.entries(PRODUCT_STATUS).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
      </Select>
      <Select aria-label="Mover a categoría" value="" disabled={patch.isPending} onChange={(e) => patch.mutate({ categoryId: e.target.value })} className="h-8 py-0" wrapperClass="w-44">
        <option value="" disabled>Mover a categoría</option>{flatten(categories.data ?? []).map(({ category: c, path }) => <option key={c.id} value={c.id}>{path}</option>)}
      </Select>
      <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (valid) patch.mutate({ priceChangePercent: change }); }}>
        <label className="flex items-center gap-1.5">Precio <input value={percent} onChange={(e) => setPercent(e.target.value)} inputMode="text" placeholder="+10" className="field tnum h-8 w-16 py-0 text-right" /> %</label>
        <Button type="submit" size="sm" disabled={!valid} loading={patch.isPending}>Aplicar</Button>
      </form>
    </div>
  );
}
