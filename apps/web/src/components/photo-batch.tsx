'use client';
import type { PhotoMatch } from '@athenea/contracts';
import { IconPhotoUp, IconX } from '@tabler/icons-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { count, plural } from '@/lib/format';
import { isPhoto, patient, sort, uploadAll, type Batch } from '@/lib/photo-batch';
import { Button, cx } from './ui';
import { uploadFile } from './upload';

type State = { step: 'idle' } | { step: 'match' } | { step: 'upload'; done: number; total: number } | { step: 'end'; products: number; failed: string[]; stopped: boolean; lost: string[]; wrong: string[] };
const NAMES_AT_ONCE = 1_000;

/** Muchas fotos de una vez: cada una dice en su nombre de qué producto es. `job`: van a una carga que se está revisando; sin él, a productos que ya están. */
export function usePhotoBatch({ job, onSaved }: { job?: string; onSaved: () => void }) {
  const [state, setState] = useState<State>({ step: 'idle' });
  const stop = useRef(false), saved = useRef(onSaved), running = state.step === 'match' || state.step === 'upload';
  useEffect(() => { saved.current = onSaved; });
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [running]);

  const start = useCallback(async (files: File[]) => {
    if (!files.length) return;
    const good = files.filter(isPhoto), wrong = files.filter((f) => !isPhoto(f)).map((f) => f.name), found: PhotoMatch[] = [];
    stop.current = false; setState({ step: 'match' });
    try {
      for (let i = 0; i < good.length; i += NAMES_AT_ONCE) found.push(...(await patient(() => api<{ found: PhotoMatch[] }>(job ? `/admin/imports/${job}/photos` : '/admin/imports/photos', { method: 'POST', body: { names: good.slice(i, i + NAMES_AT_ONCE).map((f) => f.name) } }))).found);
    } catch (error) { toast.error((error as Error).message); setState({ step: 'idle' }); return; }
    const { groups, lost }: Batch = sort(good, found), total = groups.reduce((sum, g) => sum + g.files.length, 0);
    let done = 0;
    if (total) setState({ step: 'upload', done, total });
    const result = await uploadAll(groups, {
      upload: (file) => uploadFile(file), stopped: () => stop.current, step: (n) => { done += n; setState({ step: 'upload', done, total }); },
      save: async (items) => { await (job ? api(`/admin/imports/${job}/products`, { method: 'PUT', body: { items } }) : api('/admin/catalog/photos', { method: 'PUT', body: { items } })); saved.current(); },
    });
    setState({ step: 'end', products: result.done, failed: result.failed, stopped: stop.current, lost, wrong });
  }, [job]);
  return { state, running, start, stop: () => { stop.current = true; }, close: () => setState({ step: 'idle' }) };
}
export type PhotoBatch = ReturnType<typeof usePhotoBatch>;

/** El botón que las busca. También se pueden soltar donde la pantalla lo permita. */
export function PhotoPicker({ batch, children, ...look }: { batch: PhotoBatch; children: string; variant?: 'primary' | 'secondary'; className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button {...look} loading={batch.running} onClick={() => input.current?.click()}><IconPhotoUp size={16} aria-hidden className={batch.running ? 'hidden' : undefined} />{children}</Button>
      <input ref={input} type="file" hidden multiple accept="image/jpeg,image/png,image/webp,image/avif" aria-label="Fotos de varios productos" onChange={(e) => { void batch.start([...(e.target.files ?? [])]); e.target.value = ''; }} />
    </>
  );
}

/** Cómo va la tanda y, al final, qué quedó por fuera y por qué. */
export function PhotoProgress({ batch, className }: { batch: PhotoBatch; className?: string }) {
  const { state } = batch;
  if (state.step === 'idle') return null;
  if (state.step !== 'end') {
    const part = state.step === 'upload' ? state.done / state.total : 0;
    return (
      <div role="status" className={cx('flex items-center gap-3', className)}>
        <p className="tnum shrink-0 text-ink">{state.step === 'match' ? 'Buscando de qué producto es cada foto' : `${count(state.done)} de ${plural(state.total, 'foto', 'fotos')}`}</p>
        <span aria-hidden className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-ink/8"><span className="block h-full origin-left rounded-full bg-brand transition-transform duration-300 ease-out" style={{ transform: `scaleX(${part})` }} /></span>
        <Button size="sm" variant="ghost" onClick={batch.stop}>Parar</Button>
      </div>
    );
  }
  const left = ([['No coinciden con ningún SKU ni nombre', state.lost], ['No son fotos JPG, PNG, WebP o AVIF de máximo 10 MB', state.wrong], ['No se pudieron subir. Vuelve a elegirlas', state.failed]] as const).filter(([, list]) => list.length);
  return (
    <div role="status" className={cx('flex items-start gap-3', className)}>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-ink">{state.products ? `${plural(state.products, 'producto quedó', 'productos quedaron')} con su foto` : 'Ninguna foto quedó puesta'}{state.stopped ? '. La subida se paró' : ''}</p>
        {left.map(([why, names]) => (
          <details key={why} className="mt-1 text-muted"><summary className="w-fit rounded hover:text-ink"><span className="tnum font-medium text-warn">{count(names.length)}</span> {why.charAt(0).toLowerCase() + why.slice(1)}</summary>
            <ul className="mt-1.5 max-h-40 overflow-y-auto pl-4 [scrollbar-width:thin]">{names.slice(0, 300).map((n, i) => <li key={i} className="truncate">{n}</li>)}</ul></details>
        ))}
      </div>
      <Button size="icon" variant="ghost" aria-label="Cerrar este aviso" onClick={batch.close}><IconX size={16} /></Button>
    </div>
  );
}
