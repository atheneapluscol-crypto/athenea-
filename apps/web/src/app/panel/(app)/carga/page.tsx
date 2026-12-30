'use client';
import { IconDownload, IconFileSpreadsheet } from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { IMPORT_STATUS } from '@/components/labels';
import { Badge, Button, Failed, Frame, LinkButton, PageHeader, Skeleton, buttonClass, cx } from '@/components/ui';
import { api } from '@/lib/api';
import { ago, count, plural } from '@/lib/format';
import { useSave } from '@/lib/hooks';
import type { ImportJob } from '@/lib/types';

const MAX_BYTES = 20 * 1024 * 1024;

export default function Imports() {
  const client = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [current, setCurrent] = useState<string>();
  const history = useQuery({ queryKey: ['imports'], queryFn: () => api<ImportJob[]>('/admin/imports') });
  const job = useQuery({ queryKey: ['imports', current], queryFn: () => api<ImportJob>(`/admin/imports/${current}`), enabled: Boolean(current), refetchInterval: (q) => (q.state.data?.status === 'QUEUED' ? 800 : false) });
  const upload = useSave((file: File) => { const body = new FormData(); body.append('file', file); return api<ImportJob>('/admin/imports', { method: 'POST', body }); }, {
    refresh: [], onSuccess: (created) => { client.setQueryData(['imports', created.id], created); setCurrent(created.id); void client.invalidateQueries({ queryKey: ['imports'], exact: true }); },
  });
  const confirm = useSave((id: string) => api(`/admin/imports/${id}/confirm`, { method: 'POST' }), { refresh: ['imports'] });
  const status = job.data?.status;
  useEffect(() => { if (status === 'DONE') for (const key of ['products', 'categories', 'dashboard', 'review']) void client.invalidateQueries({ queryKey: [key] }); if (status === 'DONE' || status === 'FAILED') void client.invalidateQueries({ queryKey: ['imports'], exact: true }); }, [status, client]);
  const pick = (files: FileList | null) => { const file = files?.[0]; if (file) { if (!/\.(xlsx|csv)$/i.test(file.name)) toast.error('Usa un archivo de Excel (.xlsx) o CSV'); else if (file.size > MAX_BYTES) toast.error('El archivo pesa más de 20 MB. Divídelo en dos.'); else upload.mutate(file); } if (input.current) input.current.value = ''; };
  return (
    <>
      <PageHeader title="Carga masiva" description="Sube muchos productos de una vez. Nada cambia hasta que revises el resumen y confirmes.">
        <a href="/api/admin/imports/template" download className={buttonClass()}><IconDownload size={16} />Plantilla</a>
        <a href="/api/admin/imports/export" download className={buttonClass()}><IconDownload size={16} />Catálogo actual</a>
      </PageHeader>
      <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files); }}
        className={cx('flex flex-col items-center rounded-xl border border-dashed px-6 py-9 text-center transition-colors duration-150', over ? 'border-brand bg-brand-wash' : 'border-line-strong bg-wash')}>
        <IconFileSpreadsheet size={26} stroke={1.5} className="text-muted" aria-hidden />
        <p className="mt-2.5 text-base font-medium text-ink">Arrastra aquí tu archivo</p><p className="mt-0.5 text-muted">Excel (.xlsx) o CSV, hasta 20 MB y 150.000 filas</p>
        <Button className="mt-4" variant={job.data ? 'secondary' : 'primary'} loading={upload.isPending} onClick={() => input.current?.click()}>{upload.isPending ? 'Revisando el archivo' : 'Elegir archivo'}</Button>
        <input ref={input} type="file" hidden accept=".xlsx,.csv" onChange={(e) => pick(e.target.files)} />
      </div>
      {current ? <div className="mt-6">{job.error ? <Failed error={job.error} retry={() => void job.refetch()} /> : job.data ? <Result job={job.data} confirming={confirm.isPending} onConfirm={() => confirm.mutate(job.data.id)} /> : <Skeleton className="h-40" />}</div> : null}
      {history.error && !history.data ? <div className="mt-9"><Failed error={history.error} retry={() => void history.refetch()} /></div> : null}
      {history.data?.length ? (
        <section className="mt-9">
          <h2 className="mb-3 text-base">Cargas anteriores</h2>
          <Frame><ul className="divide-y divide-line">
            {history.data.map((j) => (
              <li key={j.id}><button type="button" onClick={() => { setCurrent(j.id); window.scrollTo({ top: 0, behavior: 'smooth' }); }} aria-current={j.id === current} className={cx('flex w-full items-center gap-4 px-4 py-2.5 text-left -outline-offset-2 transition-colors duration-150 hover:bg-wash', j.id === current && 'bg-brand-wash')}>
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

function Result({ job, confirming, onConfirm }: { job: ImportJob; confirming: boolean; onConfirm: () => void }) {
  const { summary: s, errors = [] } = job;
  const label = IMPORT_STATUS[job.status];
  return (
    <Frame aria-live="polite">
      <div className="flex flex-wrap items-center gap-3 px-5 py-4">
        <div className="mr-auto min-w-0"><div className="flex items-center gap-2.5"><h2 className="truncate text-base">{job.fileName}</h2><Badge tone={label.tone}>{label.label}</Badge></div>
          <p className="mt-1 max-w-[62ch] text-muted">{{
            INVALID: 'Corrige estas filas en tu archivo y súbelo de nuevo. No se cambió nada.', READY: 'Todo está en orden. Revisa el resumen y confirma.',
            QUEUED: 'Aplicando los cambios. Puedes seguir trabajando.', DONE: 'Los cambios ya están en el catálogo.', FAILED: job.failure ?? 'No se aplicó ningún cambio.',
          }[job.status]}</p></div>
        {job.status === 'READY' || job.status === 'FAILED' ? <Button variant="primary" loading={confirming} onClick={onConfirm}>{job.status === 'FAILED' ? 'Reintentar' : `Aplicar ${plural(s.products, 'producto', 'productos')}`}</Button> : null}
        {job.status === 'DONE' ? <LinkButton href="/panel/productos?estado=DRAFT" variant="primary">Ir a revisar</LinkButton> : null}
      </div>
      <dl className="flex flex-wrap gap-x-8 gap-y-2 border-t border-line px-5 py-3">
        {[['Filas', s.rows], ['Productos nuevos', s.created], ['Se actualizan', s.updated], ['Categorías nuevas', s.newCategories.length]].map(([k, v]) => <div key={k} className="flex gap-1.5"><dt className="text-muted">{k}</dt><dd className="tnum font-medium text-ink">{count(Number(v))}</dd></div>)}
      </dl>
      {s.newCategories.length && job.status !== 'INVALID' ? <div className="border-t border-line px-5 py-3"><p className="text-muted">{job.status === 'DONE' ? 'Categorías creadas' : 'Se crearán estas categorías. Si alguna es un error de escritura, corrígela en el archivo:'}</p><ul className="mt-1.5 list-inside list-disc sm:columns-2">{s.newCategories.map((c) => <li key={c}>{c}</li>)}</ul></div> : null}
      {errors.length ? (
        <div className="max-h-96 overflow-auto border-t border-line"><table className="w-full text-left">
          <thead className="sticky top-0 bg-wash text-xs text-muted"><tr><th className="w-20 px-5 py-2 font-normal">Fila</th><th className="w-32 px-2 py-2 font-normal">Columna</th><th className="px-2 py-2 pr-5 font-normal">Qué corregir</th></tr></thead>
          <tbody className="divide-y divide-line">{errors.map((e, i) => <tr key={i}><td className="tnum px-5 py-2 text-ink">{e.row}</td><td className="px-2 py-2">{e.column || 'archivo'}</td><td className="px-2 py-2 pr-5">{e.message}</td></tr>)}</tbody>
        </table>{errors.length >= 200 ? <p className="border-t border-line px-5 py-2.5 text-muted">Se muestran los primeros 200 errores.</p> : null}</div>
      ) : null}
    </Frame>
  );
}
