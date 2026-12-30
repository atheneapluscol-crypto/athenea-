'use client';
import { HttpUrl } from '@athenea/contracts';
import { IconLink, IconPhotoPlus, IconPlus, IconStar, IconTrash, IconUpload } from '@tabler/icons-react';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { small } from '@/lib/picture';
import { Button, Input, cx } from './ui';
import { uploadFile } from './upload';

const MAX = 12;
type Change = (update: (current: string[]) => string[]) => void;

/** La foto como se ve en la página. Se suelta, se pega con Ctrl V o se elige; las demás esperan debajo. */
export function Photos({ value, onChange, max = MAX, alt = 'Foto del producto', wide = false, missing = 'Falta la foto', onBusy }: { value: string[]; onChange: Change; max?: number; alt?: string; /** Apaisada, como la pantalla de un video. */ wide?: boolean; missing?: string; /** Mientras sube, la pantalla no guarda: la foto se quedaría por fuera. */ onBusy?: (busy: boolean) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<string>();
  const [broken, setBroken] = useState<string>();
  const [link, setLink] = useState<string>();
  const [error, setError] = useState<string>();
  const [uploading, setUploading] = useState(false), busy = (on: boolean) => { setUploading(on); onBusy?.(on); };
  const [over, setOver] = useState(false);
  const shown = chosen && value.includes(chosen) ? chosen : value[0];
  const single = max === 1, full = !single && value.length >= max;

  const add = (url: string) => { onChange((c) => (single ? [url] : c.includes(url) || c.length >= max ? c : [...c, url])); setChosen(url); };
  const upload = async (files: File[]) => {
    const room = single ? 1 : max - value.length;
    if (!files.length || uploading) return;
    setError(files.length > room ? single ? 'Aquí va una sola foto: se toma la primera' : `Caben ${max} fotos en total` : undefined);
    if (!room) return;
    busy(true);
    try { for (const f of files.slice(0, room)) add(await uploadFile(f)); } catch (cause) { setError((cause as Error).message); }
    busy(false);
    if (file.current) file.current.value = '';
  };
  const addLink = () => {
    const parsed = HttpUrl.safeParse(link?.trim());
    if (!parsed.success) return setError('Pega un enlace completo, que empiece por https://');
    setError(undefined); setLink(undefined); add(parsed.data);
  };
  // Una imagen copiada de WhatsApp o de otra página se pega directo, sin guardarla antes
  const paste = useRef(upload);
  useEffect(() => { paste.current = upload; });
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => { const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/')); if (files.length) { e.preventDefault(); void paste.current(files); } };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const drag = {
    onDragOver: (e: DragEvent) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); },
    onDrop: (e: DragEvent) => { e.preventDefault(); setOver(false); void upload([...e.dataTransfer.files]); },
  };
  return (
    <div role="group" aria-label="Fotos" {...drag} className={wide ? undefined : '@max-xl:grid @max-xl:grid-cols-[9rem_minmax(0,1fr)] @max-xl:gap-x-4'}>
      <div className={cx('relative row-span-4', wide ? 'aspect-video' : 'aspect-square', 'overflow-hidden rounded-xl bg-canvas transition-shadow duration-150', over && 'shadow-[0_0_0_3px_var(--color-brand)]')}>
        {shown && broken !== shown ? <img src={small(shown, 640)} alt={alt} referrerPolicy="no-referrer" onError={() => setBroken(shown)} className="size-full object-cover" /> : (
          <button type="button" onClick={() => file.current?.click()} className="flex size-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-ink/25 px-3 text-center text-muted transition-colors duration-150 hover:border-brand hover:text-brand">
            <IconPhotoPlus size={28} stroke={1.5} aria-hidden /><span className="font-medium text-ink">{shown ? 'Esta foto no abre' : missing}</span><span className="text-xs @max-xl:hidden">Suéltala aquí, pégala con Ctrl V o haz clic para buscarla</span>
          </button>
        )}
        {uploading ? <div role="status" className="absolute inset-0 grid place-items-center bg-sheet/80 font-medium text-ink">Subiendo…</div> : null}
      </div>

      {value.length > 1 ? (
        <ul className="mt-2 grid grid-cols-5 gap-2 @max-xl:mt-0">
          {value.map((src, i) => <li key={src}><button type="button" aria-label={`Ver foto ${i + 1}${i ? '' : ', principal'}`} aria-pressed={src === shown} onClick={() => setChosen(src)} className="block aspect-square w-full overflow-hidden rounded-lg border border-line aria-pressed:border-brand aria-pressed:shadow-[0_0_0_1px_var(--color-brand)]"><img src={small(src, 160)} alt="" referrerPolicy="no-referrer" className="size-full object-cover" /></button></li>)}
        </ul>
      ) : null}

      <div className={cx('mt-2 flex items-center gap-1', !wide && '@max-xl:mt-0 @max-xl:flex-col @max-xl:items-start')}>
        {full ? null : <Button size="sm" variant="ghost" className="-ml-2 px-2!" disabled={uploading} onClick={() => file.current?.click()}>{value.length && !single ? <IconPlus size={16} aria-hidden /> : <IconUpload size={16} aria-hidden />}{value.length ? single ? 'Cambiar' : 'Otra foto' : 'Subir foto'}</Button>}
        {full ? null : <Button size="sm" variant="ghost" className="px-2!" aria-expanded={link !== undefined} onClick={() => { setError(undefined); setLink(link === undefined ? '' : undefined); }}><IconLink size={16} aria-hidden />Enlace</Button>}
        {shown ? <span className={cx('ml-auto flex', !wide && '@max-xl:-ml-2')}>
          {shown !== value[0] ? <Button size="icon" variant="ghost" aria-label="Poner de principal" title="Poner de principal" onClick={() => onChange((c) => [shown, ...c.filter((x) => x !== shown)])}><IconStar size={16} /></Button> : null}
          <Button size="icon" variant="ghost" aria-label="Quitar esta foto" title="Quitar esta foto" onClick={() => onChange((c) => c.filter((x) => x !== shown))}><IconTrash size={16} /></Button>
        </span> : null}
      </div>
      {link !== undefined ? (
        <div className="mt-1 flex gap-2">
          <Input autoFocus aria-label="Enlace de la imagen" aria-invalid={error ? true : undefined} type="url" placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); addLink(); } }} />
          <Button disabled={!link.trim()} onClick={addLink}>Agregar</Button>
        </div>
      ) : null}
      {error ? <p role="alert" className="mt-1.5 text-xs text-bad">{error}</p> : null}
      <input ref={file} type="file" hidden multiple={!single} accept="image/jpeg,image/png,image/webp,image/avif" aria-label="Archivo de imagen" onChange={(e) => void upload([...(e.target.files ?? [])])} />
    </div>
  );
}
