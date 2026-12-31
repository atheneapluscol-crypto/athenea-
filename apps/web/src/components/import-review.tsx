'use client';
import type { ImportItem, ImportShow } from '@athenea/contracts';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { sentenceCase } from '@/lib/copy';
import { count, plural } from '@/lib/format';
import { useUrlState } from '@/lib/hooks';
import { useImportItems } from '@/lib/import-items';
import type { ImportJob } from '@/lib/types';
import { ImportDetail, ImportTile } from './import-item';
import { More } from './more';
import { PhotoPicker, PhotoProgress, usePhotoBatch } from './photo-batch';
import { Picker } from './picker';
import { Button, Empty, Failed, PageHeader, Search, Skeleton, cx } from './ui';

const GRID = 'grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6';
const SHOWS: { value: ImportShow | ''; label: string }[] = [
  { value: '', label: 'Todos' }, { value: 'new', label: 'Nuevos' }, { value: 'changed', label: 'Cambian' }, { value: 'no_image', label: 'Sin foto' }, { value: 'no_price', label: 'Sin precio' }, { value: 'options', label: 'Con varias opciones' }, { value: 'far', label: 'Precios muy distintos' }, { value: 'odd', label: 'No parecen productos' }, { value: 'skipped', label: 'No se suben' },
];

/** Qué se está mirando, cuando el nombre del filtro no lo dice todo. */
const WHY: Partial<Record<ImportShow | '', string>> = {
  options: 'Los ofrecen varios proveedores o bodegas. En la página salen una sola vez, como Opción 1, Opción 2…',
  far: 'Se llaman igual, pero una opción vale más del doble que otra. Si no son el mismo producto, ábrelo y sepáralas.',
  odd: 'Por el nombre parecen envíos, garantías o notas de la bodega. Míralos antes de dejarlos por fuera.',
};

/** Todo lo que trae el archivo, como va a quedar en la página, antes de que quede. */
export function ImportReview({ job, confirming, onConfirm }: { job: ImportJob; confirming: boolean; onConfirm: () => void }) {
  const [params, set] = useUrlState();
  const show = SHOWS.find((s) => s.value === params.get('ver'))?.value ?? '', filters = { q: params.get('q') ?? '', section: params.get('seccion') ?? '', warehouse: params.get('bodega') ?? '', supplier: params.get('proveedor') ?? '', show };
  const list = useImportItems(job.id, filters), { items, facts, error, refetch, isPending, isPlaceholderData, change, split, skipAll, refresh, hasNextPage, isFetchingNextPage, fetchNextPage } = list;
  const batch = usePhotoBatch({ job: job.id, onSaved: () => void refresh() });
  const [open, setOpen] = useState<string>(), [over, setOver] = useState(false);
  const at = items.findIndex((i) => i.sku === open), current = at < 0 ? undefined : items[at];
  // Al llegar cerca del final de lo que se ha traído, lo que sigue ya viene en camino
  useEffect(() => { if (at >= 0 && at >= items.length - 8 && hasNextPage && !isFetchingNextPage) void fetchNextPage(); }, [at, items.length, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const counts = facts?.counts, sections = facts?.sections ?? [], warehouses = facts?.warehouses ?? [], suppliers = facts?.suppliers ?? [], fresh = sections.filter((s) => s.isNew);
  const lines = new Set(sections.map((s) => s.path[0])), skip = (sku: string, skipped: boolean) => {
    // Desde la ficha, quitar uno lleva al que sigue
    if (open === sku) setOpen((items[at + 1] ?? items[at - 1])?.sku);
    void change(sku, { skipped });
  };
  // Donde se dejan por fuera varios de una vez: lo que no se vende, o lo de una categoría, un proveedor o una búsqueda
  const some = ['odd', 'no_price', 'skipped'].includes(show) || Boolean(filters.q || filters.section || filters.warehouse || filters.supplier), total = list.data?.pages[0]?.total ?? 0;
  const all = useMutation({ mutationFn: skipAll, onSuccess: (n, skipped) => { toast.success(skipped ? `${plural(n, 'producto queda', 'productos quedan')} por fuera` : `${plural(n, 'producto vuelve', 'productos vuelven')} a la lista`, skipped ? { description: 'Están en «No se suben», por si quieres devolver alguno.' } : undefined); set({ q: '', ver: '', seccion: '', bodega: '', proveedor: '' }); }, onError: (e) => { toast.error(e.message); void refresh(); } });
  const separate = async (item: ImportItem, apart: boolean) => {
    const from = item.from ?? item.sku;
    // Separado deja de cumplir estos filtros: se sigue con el próximo, y el aviso deja devolverse
    if (apart && (show === 'far' || show === 'options')) setOpen((items[at + 1] ?? items[at - 1])?.sku);
    if (await split(from, apart)) toast.success(apart ? `Quedan como ${item.options.length} productos` : 'Vuelven a ser un solo producto', apart ? { description: item.name, action: { label: 'Deshacer', onClick: () => void separate({ ...item, from }, false) } } : undefined);
  };
  const files = (e: React.DragEvent) => e.dataTransfer.types.includes('Files');
  return (
    <div onDragOver={(e) => { if (files(e)) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }} onDrop={(e) => { if (files(e)) { e.preventDefault(); setOver(false); void batch.start([...e.dataTransfer.files]); } }}>
      <PageHeader back={{ href: '/panel/carga', label: 'Carga masiva' }} title={<span className="[overflow-wrap:anywhere]">{job.fileName}</span>}
        description={job.status === 'FAILED' ? <span className="text-bad">{job.failure ?? 'No se aplicó ningún cambio.'}</span> : 'Así van a quedar en la página. Nada cambia hasta que los subas.'} />

      <div className="flex flex-wrap items-end gap-x-6 border-b border-line">
        <div role="group" aria-label="Qué mostrar" className="-mb-px flex gap-5 overflow-x-auto [scrollbar-width:none]">
          {SHOWS.filter((s) => !s.value || s.value === show || counts?.[s.value]).map((s) => (
            <button key={s.value} type="button" aria-pressed={show === s.value} onClick={() => set({ ver: s.value })} className="flex h-10 items-center gap-1.5 border-b-2 border-transparent font-medium whitespace-nowrap text-muted -outline-offset-2 transition-colors duration-150 hover:text-ink aria-pressed:border-ink aria-pressed:text-ink">
              {s.label}{counts ? <span className="tnum text-xs font-normal text-muted">{count(counts[s.value || 'all'])}</span> : null}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1 py-1.5 max-md:w-full">
          {suppliers.length > 1 ? <Picker quiet label="Proveedor" placeholder="Proveedor" className="max-md:-ml-2.5" value={filters.supplier} onChange={(proveedor) => set({ proveedor })} options={[{ value: '', label: 'Todos los proveedores' }, ...suppliers.map((s) => ({ value: s.name, label: s.name, count: s.count }))]} /> : null}
          {warehouses.length > 1 ? <Picker quiet label="Bodega" placeholder="Bodega" className="max-md:-ml-2.5" value={filters.warehouse} onChange={(bodega) => set({ bodega })} options={[{ value: '', label: 'Todas las bodegas' }, ...warehouses.map((w) => ({ value: w.name, label: sentenceCase(w.name), count: w.count }))]} /> : null}
          <Search value={filters.q} onSearch={(q) => set({ q })} placeholder="Buscar por nombre o SKU" className="w-72 max-md:w-auto max-md:flex-1" />
        </div>
      </div>

      {sections.length > 1 ? (
        <nav aria-label="Categorías" className="mt-3">
          <div className="-ml-2.5 flex max-md:-mx-5 max-md:overflow-x-auto max-md:px-5 md:flex-wrap [scrollbar-width:none]">
            {[{ key: '', path: [] as string[], count: counts?.all ?? 0 }, ...sections].map((s) => (
              <button key={s.key} type="button" aria-pressed={filters.section === s.key} onClick={() => set({ seccion: s.key })} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 font-medium whitespace-nowrap text-muted transition-colors duration-150 hover:text-ink aria-pressed:bg-brand-wash aria-pressed:text-brand pointer-coarse:h-10">
                {s.key ? s.path.slice(lines.size > 1 ? 0 : -1).map(sentenceCase).join(' › ') : 'Todas'}<span className="tnum text-xs font-normal opacity-75">{count(s.count)}</span>
              </button>
            ))}
          </div>
          {fresh.length ? <p className="mt-2 text-muted">{fresh.length === sections.length ? `Las ${count(fresh.length)} categorías se crean` : `${plural(fresh.length, 'categoría se crea', 'categorías se crean')}: ${fresh.slice(0, 8).map((s) => sentenceCase(s.path.at(-1)!)).join(', ')}${fresh.length > 8 ? ` y ${fresh.length - 8} más` : ''},`}{lines.size === 1 && sections[0]!.path.length > 1 ? ` dentro de ${sentenceCase(sections[0]!.path[0]!)}` : ''} al subir la lista.</p> : null}
        </nav>
      ) : null}

      {(some || WHY[show]) && items.length ? (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="min-w-0 max-w-[70ch] text-pretty text-muted"><span className="tnum font-medium text-ink">{plural(total, 'producto', 'productos')}</span>{WHY[show] ? <>. {WHY[show]}</> : null}</p>
          {some ? <Button size="sm" loading={all.isPending} onClick={() => all.mutate(show !== 'skipped')}>{show === 'skipped' ? 'Volver a incluirlos' : total === 1 ? 'No subir este' : `No subir estos ${count(total)}`}</Button> : null}
        </div>
      ) : null}

      <div className="mt-5">
        {error && !items.length ? <Failed error={error} retry={() => void refetch()} /> : isPending ? (
          <div role="status" aria-label="Cargando" className={GRID}>{Array.from({ length: 12 }, (_, i) => <div key={i}><Skeleton className="aspect-square rounded-xl" /><Skeleton className="mt-3 h-4 w-4/5" /><Skeleton className="mt-2 h-4 w-1/2" /></div>)}</div>
        ) : items.length ? (
          <ul aria-label="Productos del archivo" className={cx(GRID, 'transition-opacity duration-150', isPlaceholderData && 'opacity-60')}>
            {items.map((i) => <ImportTile key={i.sku} item={i} onOpen={() => setOpen(i.sku)} onPhoto={(imageUrls) => void change(i.sku, { imageUrls })} onSkip={(skipped) => skip(i.sku, skipped)} />)}
          </ul>
        ) : <Empty title="Nada coincide" action={<Button onClick={() => set({ q: '', ver: '', seccion: '', bodega: '', proveedor: '' })}>Ver todos</Button>}>Prueba con otra palabra o categoría.</Empty>}
        <More list={list} />
        {isFetchingNextPage ? <p role="status" className="py-6 text-center text-muted">Cargando más…</p> : null}
      </div>

      <div className={cx('sticky bottom-0 z-20 mt-8 border-t bg-sheet py-3 transition-colors duration-150 max-xl:-mx-5 max-xl:px-5 sm:max-xl:-mx-8 sm:max-xl:px-8', over ? 'border-brand bg-brand-wash' : 'border-line')}>
        <PhotoProgress batch={batch} className="mb-3" />
        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-auto min-w-0 text-muted max-sm:w-full" role="status">{over ? <span className="font-medium text-brand">Suelta las fotos: cada una va al producto que dice su nombre</span> : counts ? <>
            <span className="tnum font-medium text-ink">{plural(counts.all, 'producto', 'productos')}</span>{counts.no_image ? <span className="tnum">, {counts.no_image === counts.all ? 'todos' : count(counts.no_image)} sin foto</span> : null}<span className="block text-xs">Llama cada foto como su SKU (ATHEST00001.jpg) y súbelas todas juntas. También se pueden poner después.</span></> : null}</p>
          <PhotoPicker batch={batch}>Subir fotos</PhotoPicker>
          <Button variant="primary" className="max-sm:flex-1" loading={confirming} disabled={!counts?.all || batch.running} onClick={onConfirm}>{job.status === 'FAILED' ? 'Reintentar' : `Subir ${plural(counts?.all ?? job.summary.products, 'producto', 'productos')}`}</Button>
        </div>
      </div>
      {current ? <ImportDetail item={current} isNew={sections.some((s) => s.isNew && s.path.join('>') === current.category.join('>'))} onClose={() => { setOpen(undefined); void refresh(); }} onPhoto={(imageUrls) => void change(current.sku, { imageUrls })} onSkip={(skipped) => skip(current.sku, skipped)} onSplit={(apart) => void separate(current, apart)}
        onPrev={at > 0 ? () => setOpen(items[at - 1]!.sku) : undefined} onNext={items[at + 1] ? () => setOpen(items[at + 1]!.sku) : undefined} /> : null}
    </div>
  );
}
