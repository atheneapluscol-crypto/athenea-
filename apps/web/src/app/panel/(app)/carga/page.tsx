'use client';
import { IconCheck, IconDownload, IconFileSpreadsheet, IconPhotoUp } from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { ImportReview } from '@/components/import-review';
import { IMPORT_STATUS } from '@/components/labels';
import { PhotoPicker, PhotoProgress, usePhotoBatch } from '@/components/photo-batch';
import { Badge, Button, Failed, Frame, LinkButton, PageHeader, Skeleton, buttonClass, cx } from '@/components/ui';
import { api } from '@/lib/api';
import { ago, count, plural } from '@/lib/format';
import { useSave, useUrlState } from '@/lib/hooks';
import type { ImportJob } from '@/lib/types';

const MAX_BYTES = 20 * 1024 * 1024;
const AFTER = ['products', 'categories', 'dashboard', 'review'];

export default function Imports() {
  const client = useQueryClient();
  const [params, set] = useUrlState(), current = params.get('carga') ?? '';
  const job = useQuery({ queryKey: ['imports', current], queryFn: () => api<ImportJob>(`/admin/imports/${current}`), enabled: Boolean(current), refetchInterval: (q) => (q.state.data?.status === 'QUEUED' ? 800 : false) });
  const open = (id: string) => { set({ carga: id, ver: '', q: '', seccion: '', bodega: '', proveedor: '' }); window.scrollTo({ top: 0 }); };
  const upload = useSave((file: File) => { const body = new FormData(); body.append('file', file); return api<ImportJob>('/admin/imports', { method: 'POST', body }); }, {
    refresh: [], onSuccess: (created) => { client.setQueryData(['imports', created.id], created); open(created.id); void client.invalidateQueries({ queryKey: ['imports'], exact: true }); },
  });
  const confirm = useSave((id: string) => api<ImportJob>(`/admin/imports/${id}/confirm`, { method: 'POST' }), { refresh: ['imports'], onSuccess: (queued) => { client.setQueryData(['imports', queued.id], queued); window.scrollTo({ top: 0 }); } });
  const status = job.data?.status;
  useEffect(() => { if (status === 'DONE') for (const key of AFTER) void client.invalidateQueries({ queryKey: [key] }); if (status === 'DONE' || status === 'FAILED') void client.invalidateQueries({ queryKey: ['imports'], exact: true }); }, [status, client]);

  if (!current) return <Start uploading={upload.isPending} onFile={(file) => upload.mutate(file)} onOpen={open} />;
  if (job.error && !job.data) return <><PageHeader back={{ href: '/panel/carga', label: 'Carga masiva' }} title="Carga" /><Failed error={job.error} retry={() => void job.refetch()} /></>;
  if (!job.data) return <Skeleton className="h-64" />;
  return status === 'READY' || status === 'FAILED' ? <ImportReview key={current} job={job.data} confirming={confirm.isPending} onConfirm={() => confirm.mutate(current)} /> : <Outcome job={job.data} />;
}

/** Donde se empieza: la lista de productos y, al lado, las fotos de los que ya están. */
function Start({ uploading, onFile, onOpen }: { uploading: boolean; onFile: (file: File) => void; onOpen: (id: string) => void }) {
  const client = useQueryClient(), input = useRef<HTMLInputElement>(null);
  const history = useQuery({ queryKey: ['imports'], queryFn: () => api<ImportJob[]>('/admin/imports') });
  const batch = usePhotoBatch({ onSaved: () => { for (const key of [...AFTER, 'product']) void client.invalidateQueries({ queryKey: [key] }); } });
  const pick = ([file]: File[]) => { if (file) { if (!/\.(xlsx|csv)$/i.test(file.name)) toast.error('Usa un archivo de Excel (.xlsx) o CSV'); else if (file.size > MAX_BYTES) toast.error('El archivo pesa más de 20 MB. Divídelo en dos.'); else onFile(file); } if (input.current) input.current.value = ''; };
  return (
    <>
      <PageHeader title="Carga masiva" description="Sube muchos productos de una vez y mira cada uno antes de que salga.">
        <a href="/api/admin/imports/template/tienda" download className={buttonClass()}><IconDownload size={16} aria-hidden />Plantilla de la Tienda</a>
        <a href="/api/admin/imports/template" download className={buttonClass()}><IconDownload size={16} aria-hidden />Plantilla completa</a>
        <a href="/api/admin/imports/export" download className={buttonClass()}><IconDownload size={16} aria-hidden />Catálogo actual</a>
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Drop onFiles={pick} icon={<IconFileSpreadsheet size={26} stroke={1.5} aria-hidden />} title="La lista de productos" action={<>
          <Button variant="primary" loading={uploading} onClick={() => input.current?.click()}>{uploading ? 'Leyendo el archivo' : 'Elegir archivo'}</Button>
          <input ref={input} type="file" hidden accept=".xlsx,.csv" aria-label="Archivo de productos" onChange={(e) => pick([...(e.target.files ?? [])])} />
        </>}>Arrastra aquí tu Excel o CSV, de hasta 20 MB. La de la Tienda lleva SKU, CATEGORIA, NOMBRE, BODEGA, PRECIO, NOMBRE BODEGA y PROVEEDOR. Si varios proveedores tienen el mismo producto, en la página sale una sola vez, con Opción 1, Opción 2 y sus precios.</Drop>
        <Drop onFiles={(files) => void batch.start(files)} icon={<IconPhotoUp size={26} stroke={1.5} aria-hidden />} title="Fotos de productos que ya están" action={batch.running ? null : <PhotoPicker batch={batch}>Elegir fotos</PhotoPicker>}>
          Suéltalas todas juntas. Cada una se llama como su SKU: ATHEST00001.jpg y, si hay más, ATHEST00001-2.jpg.
          <PhotoProgress batch={batch} className="mt-4 w-full text-left" />
        </Drop>
      </div>
      {history.error && !history.data ? <div className="mt-9"><Failed error={history.error} retry={() => void history.refetch()} /></div> : null}
      {history.data?.length ? (
        <section className="mt-9">
          <h2 className="mb-3 text-base">Cargas anteriores</h2>
          <Frame><ul className="divide-y divide-line">
            {history.data.map((j) => (
              <li key={j.id}><button type="button" onClick={() => onOpen(j.id)} className="flex w-full items-center gap-4 px-4 py-2.5 text-left -outline-offset-2 transition-colors duration-150 hover:bg-wash">
                <span className="min-w-0 flex-1"><span className="block truncate font-medium text-ink">{j.fileName}</span><span className="tnum block text-xs text-muted">{plural(j.summary.products, 'producto', 'productos')}</span></span>
                <span className="text-muted max-sm:hidden">{ago(j.createdAt)}</span><Badge tone={IMPORT_STATUS[j.status].tone}>{IMPORT_STATUS[j.status].label}</Badge>
              </button></li>
            ))}
          </ul></Frame>
        </section>
      ) : null}
    </>
  );
}

function Drop({ icon, title, children, action, onFiles }: { icon: ReactNode; title: string; children: ReactNode; action: ReactNode; onFiles: (files: File[]) => void }) {
  const [over, setOver] = useState(false);
  return (
    <section aria-label={title} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }} onDrop={(e) => { e.preventDefault(); setOver(false); onFiles([...e.dataTransfer.files]); }}
      className={cx('flex flex-col items-center rounded-xl border border-dashed px-6 py-9 text-center transition-colors duration-150', over ? 'border-brand bg-brand-wash' : 'border-line-strong bg-wash')}>
      <span className="text-muted">{icon}</span><h2 className="mt-2.5 text-base">{title}</h2><div className="mt-1 max-w-[52ch] text-pretty text-muted">{children}</div>
      {action ? <div className="mt-4">{action}</div> : null}
    </section>
  );
}

/** Una carga que ya se aplicó, que se está aplicando o que no se pudo leer. */
function Outcome({ job }: { job: ImportJob }) {
  const { summary: s, errors = [], status } = job, busy = status === 'QUEUED', done = status === 'DONE';
  const facts = [['Nuevos', s.created], ['Ya estaban', s.updated], ['Con varias opciones', s.several ?? 0], ['Categorías nuevas', s.newCategories.length], ['No se subieron', s.skipped ?? 0]].filter(([, v]) => v);
  return (
    <>
      <PageHeader back={{ href: '/panel/carga', label: 'Carga masiva' }} title={<span className="[overflow-wrap:anywhere]">{job.fileName}</span>} />
      <Frame aria-live="polite">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-5">
          {done ? <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-ok-wash text-ok"><IconCheck size={20} /></span> : busy ? <span aria-hidden className="size-6 shrink-0 animate-spin rounded-full border-2 border-brand border-r-transparent" /> : null}
          <div className="mr-auto min-w-0"><h2 className="text-base">{done ? `${plural(s.products, 'producto ya está', 'productos ya están')} en el catálogo` : busy ? `Subiendo ${plural(s.products, 'producto', 'productos')} al catálogo` : 'Hay filas por corregir'}</h2>
            <p className="mt-0.5 max-w-[62ch] text-muted">{done ? 'La página los muestra en unos segundos.' : busy ? 'Puedes seguir trabajando.' : 'Corrígelas en tu archivo y súbelo de nuevo. No se cambió nada.'}</p></div>
          {done ? <div className="flex flex-wrap gap-2">{s.store ? <a href="/categoria/tienda" target="_blank" rel="noopener" className={buttonClass()}>Ver la Tienda</a> : null}<LinkButton href={`/panel/productos?${s.store ? 'categoria=tienda&' : ''}falta=no_image`} variant="primary">Poner las fotos que faltan</LinkButton></div> : null}
        </div>
        {done && facts.length ? <dl className="flex flex-wrap gap-x-8 gap-y-2 border-t border-line px-5 py-3">{facts.map(([k, v]) => <div key={k} className="flex gap-1.5"><dt className="text-muted">{k}</dt><dd className="tnum font-medium text-ink">{count(Number(v))}</dd></div>)}</dl> : null}
        {/* Quien suma las filas de sus archivos espera otro total: aquí se dice por qué no es ese */}
        {done && s.store && s.rows > s.products ? <p className="max-w-[80ch] px-5 pb-4 text-pretty text-muted">Tu archivo traía {plural(s.rows, 'fila', 'filas')}. Lo que se llama igual va una sola vez, y cada proveedor o bodega es una de sus opciones. Lo que ya estaba se actualizó: no suma productos.</p> : null}
        {errors.length ? (
          <div className="max-h-[60vh] overflow-auto border-t border-line"><table className="w-full text-left">
            <thead className="sticky top-0 bg-wash text-xs text-muted"><tr><th className="w-20 px-5 py-2 font-normal">Fila</th><th className="w-32 px-2 py-2 font-normal">Columna</th><th className="px-2 py-2 pr-5 font-normal">Qué corregir</th></tr></thead>
            <tbody className="divide-y divide-line">{errors.map((e, i) => <tr key={i}><td className="tnum px-5 py-2 text-ink">{e.row}</td><td className="px-2 py-2">{e.column || 'archivo'}</td><td className="px-2 py-2 pr-5">{e.message}</td></tr>)}</tbody>
          </table>{errors.length >= 200 ? <p className="border-t border-line px-5 py-2.5 text-muted">Se muestran los primeros 200 errores.</p> : null}</div>
        ) : null}
      </Frame>
    </>
  );
}
