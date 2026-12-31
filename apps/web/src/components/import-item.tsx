'use client';
import type { ImportItem } from '@athenea/contracts';
import { IconArrowBackUp, IconChevronLeft, IconChevronRight, IconPhotoPlus, IconX } from '@tabler/icons-react';
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { sentenceCase } from '@/lib/copy';
import { cop, priceRange } from '@/lib/format';
import { isPhoto } from '@/lib/photo-batch';
import { small } from '@/lib/picture';
import { optionLabel, productName } from '@/lib/product';
import { Photos } from './photos';
import { Glyph } from './site/glyphs';
import { Button, FAR, cx } from './ui';
import { uploadFile } from './upload';

const leaf = (item: ImportItem) => item.category.at(-1) ?? '';
/** La foto como queda en la página; si falta, la figura de su sección, que es lo que ve la gente mientras tanto. */
const Face = ({ item, size }: { item: ImportItem; size: number }) => {
  const [broken, setBroken] = useState<string>(), src = item.imageUrls[0];
  return src && broken !== src ? <img src={small(src, size)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(src)} className="size-full object-cover" />
    : <span className="grid size-full place-items-center bg-night"><Glyph name={leaf(item)} className="w-1/2" /></span>;
};
/** Los mismos precios que va a mostrar la página y, si ya estaba con otro, el de hoy. */
const Cost = ({ item }: { item: ImportItem }) => {
  const now = priceRange(item.minPrice, item.maxPrice), was = item.before && priceRange(item.before.minPrice, item.before.maxPrice);
  return <>{was && was !== now ? <s className="text-muted"><span className="sr-only">Antes </span>{was}</s> : null}<span className={item.minPrice === null ? 'text-warn' : 'text-ink'}>{now}</span></>;
};

/** Un producto antes de subirlo, como la tarjeta de la página. Debajo de la línea, lo que solo se ve en el panel. */
export function ImportTile({ item, onOpen, onPhoto, onSkip }: { item: ImportItem; onOpen: () => void; onPhoto: (urls: string[]) => void; onSkip: (skipped: boolean) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false), [over, setOver] = useState(false);
  const { title, detail } = productName(item.name);
  const put = async (files: File[]) => {
    const [file] = files.filter(isPhoto);
    if (!file) { if (files.length) toast.error('Usa una imagen JPG, PNG, WebP o AVIF de máximo 10 MB'); return; }
    setBusy(true);
    try { onPhoto([await uploadFile(file), ...item.imageUrls].slice(0, 12)); } catch (error) { toast.error((error as Error).message); }
    setBusy(false);
  };
  // Una sola foto suelta sobre la tarjeta es de ese producto. Varias a la vez las reparte la pantalla, por su nombre
  const drag = {
    onDragOver: (e: DragEvent) => { if (e.dataTransfer.types.includes('Files') && e.dataTransfer.items.length === 1) { e.preventDefault(); e.stopPropagation(); setOver(true); } },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); },
    onDrop: (e: DragEvent) => { setOver(false); if (e.dataTransfer.files.length === 1) { e.preventDefault(); e.stopPropagation(); void put([...e.dataTransfer.files]); } },
  };
  const tool = 'grid size-9 place-items-center rounded-full bg-sheet text-ink shadow-button transition-opacity duration-150 hover:text-brand focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:size-10 pointer-fine:opacity-0';
  return (
    <li className={cx('group relative flex min-w-0 [contain-intrinsic-height:auto_20rem]', FAR)} {...drag}>
      <button type="button" onClick={onOpen} aria-label={`Ver ${item.name}`} className="flex w-full flex-col rounded-xl text-left">
        <span className={cx('relative block aspect-square w-full shrink-0 overflow-hidden rounded-xl bg-canvas transition-shadow duration-150', over ? 'shadow-[0_0_0_3px_var(--color-brand)]' : 'group-hover:shadow-[0_0_0_2px_var(--color-ink)]')}>
          <Face item={item} size={320} />
          {item.noPrice || item.changed ? <span className="absolute bottom-2 left-2 rounded-full bg-warn-wash px-2.5 py-0.5 text-xs font-medium text-warn">{item.noPrice ? 'Sin precio' : 'Cambia'}</span> : null}
          {busy || over ? <span role="status" className="absolute inset-0 grid place-items-center bg-sheet/85 px-2 text-center font-medium text-ink">{busy ? 'Subiendo…' : 'Suelta la foto aquí'}</span> : null}
        </span>
        <span className="mt-2.5 line-clamp-2 font-medium text-pretty text-ink [overflow-wrap:anywhere]">{title}{detail ? <span className="font-normal text-muted"> {detail}</span> : null}</span>
        <span className="mt-0.5 block w-full truncate text-muted">{sentenceCase(leaf(item))}</span>
        <span className="tnum mt-0.5 mb-2 flex flex-wrap gap-x-2"><Cost item={item} /></span>
        <span className="tnum mt-auto flex w-full justify-between gap-2 border-t border-line pt-1.5 text-xs text-muted"><span className="truncate">{item.sku}</span><span className="truncate">{item.options.length > 1 ? `${item.options.length} opciones` : item.options[0]?.supplier ?? sentenceCase(item.options[0]?.warehouse ?? '')}</span></span>
      </button>
      <span className="absolute top-2 right-2 flex gap-1.5">
        {item.skipped ? <button type="button" title="Volver a incluirlo" aria-label={`Volver a incluir ${item.name}`} onClick={() => onSkip(false)} className={tool}><IconArrowBackUp size={17} /></button> : <>
          <button type="button" title="Poner foto" aria-label={`Poner foto a ${item.name}`} disabled={busy} onClick={() => input.current?.click()} className={tool}><IconPhotoPlus size={17} /></button>
          <button type="button" title="No subir este" aria-label={`No subir ${item.name}`} onClick={() => onSkip(true)} className={cx(tool, 'pointer-coarse:hidden')}><IconX size={17} /></button>
        </>}
      </span>
      <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp,image/avif" aria-label={`Archivo de la foto de ${item.name}`} onChange={(e) => { void put([...(e.target.files ?? [])]); e.target.value = ''; }} />
    </li>
  );
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 border-t border-line py-2.5"><dt className="text-muted">{name}</dt><dd className="tnum min-w-0 text-ink [overflow-wrap:anywhere]">{children}</dd></div>;

/** Quién ofrece cada opción y a cuánto. Si una vale mucho más que otra, puede que solo compartan el nombre. */
function Offers({ item, busy, onSplit }: { item: ImportItem; busy: boolean; onSplit: (apart: boolean) => void }) {
  const far = item.minPrice && item.maxPrice! > 2 * item.minPrice, ours = item.options.some((o) => o.supplier || o.warehouse);
  return (
    <section aria-label="Opciones" className="mt-4">
      <ul className="space-y-2.5">
        {item.options.map((o, i) => (
          <li key={o.sku ?? o.label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3">
            {/* A uno que ya está se le suman las suyas: el número lo dice el catálogo */}
            <span className="font-medium text-ink">{item.before && ours ? o.supplier ?? `Oferta ${i + 1}` : optionLabel(o.label)}</span><span className={cx('tnum', o.price === null ? 'text-warn' : 'text-ink')}>{o.price === null ? 'Consultar' : cop(o.price)}</span>
            {ours ? <span className="col-span-2 text-xs text-muted [overflow-wrap:anywhere]">{[item.before ? null : o.supplier, o.warehouse, [o.sku, ...(o.also ?? [])].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</span> : null}
          </li>
        ))}
      </ul>
      {ours ? <p className={cx('mt-3', far ? 'text-warn' : 'text-muted')}>{far ? 'Una vale más del doble que otra. ' : ''}¿No son el mismo producto? <button type="button" disabled={busy} className="font-medium text-brand hover:underline" onClick={() => onSplit(true)}>Separarlos</button></p> : null}
    </section>
  );
}

/** Un producto en grande, con todo lo que trae su fila. Se pega la foto con Ctrl V, y con las flechas se pasa al siguiente. */
export function ImportDetail({ item, isNew, onClose, onPhoto, onSkip, onSplit, onPrev, onNext }: { item: ImportItem; /** Su sección se va a crear. */ isNew: boolean; onClose: () => void; onPhoto: (urls: string[]) => void; onSkip: (skipped: boolean) => void; onSplit: (apart: boolean) => void; onPrev?: () => void; onNext?: () => void }) {
  const box = useRef<HTMLDialogElement>(null), step = useRef({ onPrev, onNext });
  const [busy, setBusy] = useState(false);
  useEffect(() => { step.current = { onPrev, onNext }; });
  useEffect(() => { box.current?.showModal(); }, []);
  const { title, detail } = productName(item.name), { before, options } = item, several = options.length > 1, [only] = options;
  return (
    <dialog ref={box} aria-label={item.name} onClose={onClose} onClick={(e) => { if (e.target === box.current) box.current?.close(); }}
      onKeyDown={(e) => { if (busy || (e.target as Element).matches('input, textarea')) return; const go = e.key === 'ArrowRight' ? step.current.onNext : e.key === 'ArrowLeft' ? step.current.onPrev : undefined; if (go) { e.preventDefault(); go(); } }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(50rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl bg-sheet p-0 text-text shadow-float">
      <div className="@container p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-1">
          <p className="mr-auto font-medium text-muted">{item.skipped ? 'No se va a subir' : before ? item.changed ? 'Ya está en el catálogo, y cambia' : 'Ya está en el catálogo, igual' : 'Producto nuevo'}</p>
          <Button variant="ghost" size="icon" aria-label="Producto anterior" disabled={!onPrev || busy} onClick={onPrev}><IconChevronLeft size={18} /></Button>
          <Button variant="ghost" size="icon" aria-label="Producto siguiente" disabled={!onNext || busy} onClick={onNext}><IconChevronRight size={18} /></Button>
          <Button variant="ghost" size="icon" aria-label="Cerrar" onClick={() => box.current?.close()}><IconX size={18} /></Button>
        </div>
        <div className="grid gap-x-7 gap-y-5 sm:grid-cols-[17rem_minmax(0,1fr)]">
          <div><Photos key={item.sku} value={item.imageUrls} onBusy={setBusy} onChange={(update) => onPhoto(update(item.imageUrls))} /></div>
          <div className="flex min-w-0 flex-col">
            <h2 className="text-lg text-balance [overflow-wrap:anywhere]">{title}{detail ? <span className="font-normal text-muted"> {detail}</span> : null}</h2>
            <p className="tnum mt-1 flex flex-wrap gap-x-2 text-lg"><Cost item={item} /></p>
            <dl className="mt-4 border-b border-line">
              <Fact name="Categoría">{item.category.map(sentenceCase).join(' › ')}{isNew ? <span className="block text-muted">Se crea con esta carga</span> : null}</Fact>
              {item.description ? <Fact name="Descripción"><span className="line-clamp-4">{item.description}</span></Fact> : null}
              {several ? null : <><Fact name="SKU">{[item.sku, ...(only?.also ?? [])].join(', ')}</Fact>{only?.supplier ? <Fact name="Proveedor">{only.supplier}</Fact> : null}{only?.warehouse ? <Fact name="Bodega">{only.warehouse}</Fact> : null}</>}
              {before && before.name !== item.name ? <Fact name="Hoy se llama">{before.name}</Fact> : null}
            </dl>
            {several ? <Offers item={item} onSplit={onSplit} busy={busy} /> : null}
            {item.from ? <p className="mt-3 text-muted">Lo separaste de otros que se llaman igual. <button type="button" className="font-medium text-brand hover:underline" onClick={() => onSplit(false)}>Volver a juntarlos</button></p> : null}
            {item.noPrice ? <p className="mt-3 text-warn">No trae precio: en la página diría «Consultar precio».</p> : null}
            <p className="mt-3 text-xs text-muted">{several ? 'El proveedor, la bodega y el SKU solo se ven en el panel. En la página dice Opción 1, Opción 2…' : 'El SKU, el proveedor y la bodega solo se ven en el panel.'}</p>
            <div className="mt-auto pt-5"><Button onClick={() => onSkip(!item.skipped)} disabled={busy}>{item.skipped ? <><IconArrowBackUp size={16} aria-hidden />Volver a incluirlo</> : <><IconX size={16} aria-hidden />No subir este producto</>}</Button></div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
