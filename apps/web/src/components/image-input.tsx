'use client';
import { IconStar, IconUpload, IconX } from '@tabler/icons-react';
import { HttpUrl, UploadInput } from '@athenea/contracts';
import { useRef, useState } from 'react';
import { api } from '@/lib/api';
import { Button, Input, Thumb } from './ui';

export async function uploadFile(file: File, wrong = 'Usa una imagen JPG, PNG, WebP o AVIF de máximo 10 MB'): Promise<string> {
  const input = UploadInput.safeParse({ contentType: file.type, size: file.size });
  if (!input.success) throw new Error(wrong);
  const target = await api<{ uploadUrl: string; publicUrl: string; headers: Record<string, string> }>('/admin/media/uploads', { method: 'POST', body: input.data });
  const res = await fetch(target.uploadUrl, { method: 'PUT', body: file, headers: target.headers }).catch(() => undefined);
  if (!res?.ok) throw new Error('No se pudo subir el archivo. Intenta de nuevo.');
  return target.publicUrl;
}

/** PDF de una guía: se sube, o se pega el enlace si ya está en internet. */
export function DocumentInput({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string>();
  const [uploading, setUploading] = useState(false);
  const upload = async (chosen?: File) => {
    if (!chosen) return;
    setUploading(true); setError(undefined);
    try { onChange(await uploadFile(chosen, 'Usa un PDF de máximo 10 MB')); } catch (cause) { setError((cause as Error).message); }
    setUploading(false);
    if (file.current) file.current.value = '';
  };
  return (
    <div>
      <div className="flex gap-2 max-sm:flex-wrap">
        <Input aria-label="Enlace del PDF" type="url" placeholder="Pega el enlace del PDF" value={value} onChange={(e) => onChange(e.target.value)} />
        <Button loading={uploading} onClick={() => file.current?.click()}>{uploading ? null : <IconUpload size={16} />}Subir PDF</Button>
        <input ref={file} type="file" hidden accept="application/pdf" aria-label="Archivo PDF" onChange={(e) => void upload(e.target.files?.[0])} />
      </div>
      {error ? <p role="alert" className="mt-1.5 text-xs text-bad">{error}</p> : null}
    </div>
  );
}

/** Recibe una función para no perder cambios hechos mientras el archivo sube. */
export function ImageInput({ value, onChange, max = 12 }: { value: string[]; onChange: (update: (current: string[]) => string[]) => void; max?: number }) {
  const file = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string>();
  const [uploading, setUploading] = useState(false);
  const add = (next: string) => onChange((current) => (max === 1 ? [next] : current.includes(next) || current.length >= max ? current : [...current, next]));
  const addUrl = () => {
    const parsed = HttpUrl.safeParse(url.trim());
    if (!parsed.success) return setError('Pega un enlace completo, que empiece por https://');
    setError(undefined); setUrl(''); add(parsed.data);
  };
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true); setError(undefined);
    try { for (const f of [...files].slice(0, max)) add(await uploadFile(f)); } catch (cause) { setError((cause as Error).message); }
    setUploading(false);
    if (file.current) file.current.value = '';
  };
  return (
    <div>
      {value.length ? (
        <ul className="mb-3 flex flex-wrap gap-3">
          {value.map((src, i) => (
            <li key={src} className="w-24">
              <Thumb src={src} className={max === 1 ? 'aspect-video w-full' : 'aspect-square w-full'} />
              <div className="mt-1 flex items-center justify-between">
                {max === 1 || i === 0 ? <span className="text-xs text-muted">{max === 1 ? '' : 'Principal'}</span> : <button type="button" className="flex items-center gap-1 rounded text-xs text-brand hover:underline" onClick={() => onChange((c) => [src, ...c.filter((x) => x !== src)])}><IconStar size={12} aria-hidden />Principal</button>}
                <button type="button" aria-label={`Quitar imagen ${i + 1}`} className="relative rounded p-0.5 text-muted before:absolute before:-inset-2 hover:text-bad" onClick={() => onChange((c) => c.filter((x) => x !== src))}><IconX size={14} /></button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {max === 1 || value.length < max ? (
        <div className="flex gap-2 max-sm:flex-wrap">
          <Input aria-label="Enlace de la imagen" aria-invalid={error ? true : undefined} type="url" placeholder="Pega el enlace de una imagen" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); addUrl(); } }} />
          <Button disabled={!url.trim()} onClick={addUrl}>Agregar</Button>
          <Button loading={uploading} onClick={() => file.current?.click()}>{uploading ? null : <IconUpload size={16} />}Subir</Button>
          <input ref={file} type="file" hidden multiple={max > 1} accept="image/jpeg,image/png,image/webp,image/avif" onChange={(e) => void upload(e.target.files)} />
        </div>
      ) : null}
      {error ? <p role="alert" className="mt-1.5 text-xs text-bad">{error}</p> : null}
    </div>
  );
}
