'use client';
import type { SupportAttachment } from '@athenea/contracts';
import { IconArrowUp, IconMicrophone, IconPaperclip, IconPhoto, IconPlayerPause, IconPlayerPlay, IconTrash, IconX } from '@tabler/icons-react';
import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react';
import { api } from '@/lib/api';

const MAX_BYTES = 5 * 1024 * 1024;
const PICK = 'image/jpeg,image/png,image/webp,audio/webm,audio/ogg,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav';
const RECORDS = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'];

const clock = (seconds: number) => { const s = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0; return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const wrongFile = (file: File) => (!file.size ? 'El archivo está vacío.' : file.size > MAX_BYTES ? 'El archivo pesa más de 5 MB.' : /^(image|audio)\//.test(file.type) ? null : 'Solo puedes enviar imágenes o audios.');

export function uploadSupportFile<T>(url: string, file: File, text: string): Promise<T> {
  const body = new FormData();
  body.append('file', file, file.name);
  if (text) body.append('text', text);
  return api<T>(url, { method: 'POST', body });
}

function useRecorder(onDone: (file: File) => void, onError: (message: string) => void) {
  const [seconds, setSeconds] = useState<number>();
  const now = useRef<{ recorder: MediaRecorder; keep: boolean; gone: boolean }>(undefined);
  const stop = (keep: boolean) => { if (now.current) { now.current.keep = keep; if (now.current.recorder.state !== 'inactive') now.current.recorder.stop(); } };
  useEffect(() => () => { if (now.current) { now.current.gone = true; now.current.keep = false; if (now.current.recorder.state !== 'inactive') now.current.recorder.stop(); } }, []);

  const start = async () => {
    if (now.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return onError('Este navegador no graba audio. Puedes adjuntarlo con el clip.');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null);
    if (!stream) return onError('Para grabar, permite el uso del micrófono.');
    const mimeType = RECORDS.find((m) => MediaRecorder.isTypeSupported(m)), recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined), chunks: Blob[] = [], mine = { recorder, keep: false, gone: false }, from = Date.now();
    now.current = mine;
    const timer = setInterval(() => setSeconds((Date.now() - from) / 1000), 250);
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    recorder.onstop = () => {
      clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); now.current = undefined;
      if (mine.gone) return;
      setSeconds(undefined);
      const type = (recorder.mimeType || 'audio/webm').split(';')[0]!, blob = new Blob(chunks, { type });
      if (mine.keep && blob.size) onDone(new File([blob], `nota-de-voz.${type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'}`, { type }));
    };
    recorder.start(); setSeconds(0);
  };
  return { seconds, start, send: () => stop(true), cancel: () => stop(false) };
}

const BARS = 32, FLAT = Array.from({ length: BARS }, () => 0.14);
type Sound = { bars: number[]; length: number };
const sounds = new Map<string, Promise<Sound | null>>();
/** La onda de verdad y cuánto dura, leídas del propio audio. Si este navegador no lo entiende, la onda queda plana y suena igual. */
async function readSound(url: string): Promise<Sound | null> {
  try {
    const data = await (await fetch(url, { credentials: 'same-origin' })).arrayBuffer(), audio = await new OfflineAudioContext(1, 1, 16_000).decodeAudioData(data), wave = audio.getChannelData(0), step = Math.max(1, Math.floor(wave.length / BARS));
    const loud = Array.from({ length: BARS }, (_, i) => { let sum = 0; for (let j = i * step; j < Math.min(wave.length, (i + 1) * step); j += 8) sum += wave[j]! ** 2; return Math.sqrt((sum * 8) / step); }), top = Math.max(...loud, 0.01);
    return { length: audio.duration, bars: loud.map((v) => Math.max(0.14, v / top)) };
  } catch { return null; }
}

const PLAYING = 'athenea:audio';
function VoiceNote({ id, url }: { id: string; url: string }) {
  const box = useRef<HTMLDivElement>(null), audio = useRef<HTMLAudioElement>(null);
  const [sound, setSound] = useState<Sound | null>(null);
  const [known, setKnown] = useState(0);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [broken, setBroken] = useState(false);

  // El audio se lee cuando se llega a él, no todos los de la conversación de una vez. El que va en camino (`blob:`), cuando ya llegó
  useEffect(() => {
    let gone = false;
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting || url.startsWith('blob:')) return;
      seen.disconnect();
      const reading = sounds.get(id) ?? readSound(url);
      sounds.set(id, reading);
      void reading.then((found) => { if (!gone) setSound(found); });
    });
    seen.observe(box.current!);
    const other = (e: Event) => { if ((e as CustomEvent<string>).detail !== id) audio.current?.pause(); };
    window.addEventListener(PLAYING, other);
    return () => { gone = true; seen.disconnect(); window.removeEventListener(PLAYING, other); };
  }, [id, url]);

  const length = sound?.length || known, bars = sound?.bars ?? FLAT;
  const toggle = () => {
    const el = audio.current!;
    if (!el.paused) return el.pause();
    window.dispatchEvent(new CustomEvent(PLAYING, { detail: id }));
    setBroken(false);
    el.play().catch((error: Error) => { if (error.name !== 'AbortError' && error.name !== 'NotAllowedError') setBroken(true); });
  };
  return (
    <div ref={box} className="flex w-64 max-w-full items-center gap-3 py-1">
      {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- notas de voz de una conversación: no tienen subtítulos */}
      <audio ref={audio} preload="none" src={url} onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)} onDurationChange={(e) => { if (Number.isFinite(e.currentTarget.duration)) setKnown(e.currentTarget.duration); }}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setAt(0); }} onError={() => setBroken(true)} />
      <button type="button" onClick={toggle} aria-label={playing ? 'Pausar nota de voz' : 'Oír nota de voz'} className="grid size-10 shrink-0 place-items-center rounded-full bg-current/12 transition-[background-color,transform] duration-150 hover:bg-current/20 active:scale-95">
        {playing ? <IconPlayerPause size={20} className="fill-current" aria-hidden /> : <IconPlayerPlay size={20} className="translate-x-px fill-current" aria-hidden />}
      </button>
      <div className="relative flex h-8 min-w-0 flex-1 items-center gap-0.5">
        {bars.map((v, i) => <span key={i} aria-hidden style={{ height: `${v * 100}%` }} className={`flex-1 rounded-full bg-current transition-[height,opacity] duration-300 ease-out ${length && (i + 0.5) / BARS <= at / length ? '' : 'opacity-35'}`} />)}
        <input type="range" min={0} max={length || 1} step={0.05} value={Math.min(at, length || 1)} disabled={!length} aria-label="Por dónde va la nota de voz" aria-valuetext={`${clock(at)} de ${clock(length)}`}
          onChange={(e) => { const to = Number(e.target.value); audio.current!.currentTime = to; setAt(to); }} className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default" />
      </div>
      <span className="tnum w-9 shrink-0 text-right text-sm opacity-80">{broken ? 'Error' : clock(at || Math.round(length))}</span>
    </div>
  );
}

/** La imagen en grande, encima de la conversación: Escape cierra la imagen, no el chat. */
function Viewer({ url, name, onClose }: { url: string; name: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!, own = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') e.stopPropagation(); };
    el.showModal(); el.addEventListener('keydown', own);
    return () => el.removeEventListener('keydown', own);
  }, []);
  return (
    <dialog ref={ref} aria-label={name} onClose={onClose} onClick={() => ref.current?.close()} className="m-0 size-full max-h-none max-w-none place-items-center bg-transparent p-4 backdrop:bg-night/85 open:grid sm:p-10">
      <img src={url} alt={name} className="max-h-[calc(100dvh-6rem)] max-w-full rounded-xl object-contain" />
      <button type="button" aria-label="Cerrar imagen" className="absolute top-[calc(env(safe-area-inset-top,0px)+1rem)] right-4 grid size-11 place-items-center rounded-full bg-night/70 text-white transition-colors hover:bg-night"><IconX size={24} aria-hidden /></button>
    </dialog>
  );
}

export function Attachments({ items }: { items: SupportAttachment[] }) {
  const [open, setOpen] = useState<SupportAttachment>();
  return (
    <>
      {items.map((file) => (file.kind === 'image' ? (
        <button key={file.id} type="button" onClick={() => setOpen(file)} aria-label={`Ver en grande: ${file.name}`} className="block cursor-zoom-in overflow-hidden rounded-xl">
          <img src={file.url} alt={file.name} loading="lazy" decoding="async" className="max-h-72 min-h-16 w-auto max-w-full object-cover sm:max-w-72" />
        </button>
      ) : <VoiceNote key={file.id} id={file.id} url={file.url} />))}
      {open ? <Viewer url={open.url} name={open.name} onClose={() => setOpen(undefined)} /> : null}
    </>
  );
}

const ICON = 'grid size-10 shrink-0 place-items-center rounded-full transition-[background-color,color,transform] duration-150 active:scale-95';
/**
 * Donde se escribe, igual en la página y en el panel. Un clip para todo lo que se adjunta; a la derecha, el micrófono, que al escribir pasa a ser enviar.
 * La nota de voz se envía al terminar de grabar.
 */
export function Composer({ draft, onDraft, onSend, label, placeholder, look }: { draft: string; onDraft: (text: string) => void; onSend: (text: string, file: File | null) => void; label: string; placeholder: string; look: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null), input = useRef<HTMLInputElement>(null);
  const voice = useRecorder((note) => { const wrong = wrongFile(note); if (wrong) setError(wrong); else onSend('', note); }, setError);
  const recording = voice.seconds !== undefined, ready = draft.trim() !== '' || file !== null;

  useLayoutEffect(() => { const el = area.current; if (!el) return; el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; }, [draft, recording]);

  const pick = (next?: File) => { if (!next) return; const wrong = wrongFile(next); setError(wrong); if (!wrong) { setFile(next); area.current?.focus(); } };
  const submit = (e?: FormEvent) => { e?.preventDefault(); if (!ready) return; onSend(draft.trim(), file); onDraft(''); setFile(null); setError(null); area.current?.focus(); };
  const keys = (e: KeyboardEvent) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } };
  const paste = (e: ClipboardEvent) => { const image = [...e.clipboardData.files].find((f) => f.type.startsWith('image/')); if (image) { e.preventDefault(); pick(image); } };

  return (
    <form onSubmit={submit}>
      {error ? <p role="alert" className="mb-2 px-3 text-sm text-bad">{error}</p> : null}
      <div className="rounded-3xl border border-line-strong bg-sheet p-1 transition-colors duration-150 focus-within:border-brand">
        {file ? (
          <p className="mx-2 mt-1.5 mb-1 flex items-center gap-2 text-sm text-ink">
            {file.type.startsWith('image/') ? <IconPhoto size={16} className="shrink-0 text-brand" aria-hidden /> : <IconMicrophone size={16} className="shrink-0 text-brand" aria-hidden />}
            <span className="min-w-0 flex-1 truncate">{file.name}</span>
            <button type="button" onClick={() => setFile(null)} aria-label="Quitar archivo" className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/6 hover:text-ink"><IconX size={16} aria-hidden /></button>
          </p>
        ) : null}
        {recording ? (
          <div className="flex items-center gap-1">
            <button type="button" onClick={voice.cancel} aria-label="Borrar la grabación" className={`${ICON} text-muted hover:bg-ink/6 hover:text-bad`}><IconTrash size={20} aria-hidden /></button>
            <p role="status" className="flex flex-1 items-center gap-2.5 px-2 text-base text-ink"><span className="size-2.5 animate-pulse rounded-full bg-bad" aria-hidden />Grabando <span className="tnum text-muted">{clock(voice.seconds!)}</span></p>
            <button type="button" onClick={voice.send} aria-label="Enviar nota de voz" className={`${ICON} ${look}`}><IconArrowUp size={20} aria-hidden /></button>
          </div>
        ) : (
          <div className="flex items-end gap-1">
            <input ref={input} type="file" accept={PICK} hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
            <button type="button" onClick={() => input.current?.click()} aria-label="Adjuntar imagen o audio" className={`${ICON} text-muted hover:bg-ink/6 hover:text-ink`}><IconPaperclip size={20} aria-hidden /></button>
            <textarea ref={area} rows={1} maxLength={2_000} enterKeyHint="send" value={draft} onChange={(e) => { onDraft(e.target.value); setError(null); }} onKeyDown={keys} onPaste={paste} placeholder={placeholder} aria-label={label}
              className="max-h-36 min-h-10 flex-1 resize-none bg-transparent px-1 py-2 text-base text-ink outline-none [scrollbar-width:thin] pointer-coarse:text-[1rem]" />
            {ready ? <button type="submit" aria-label="Enviar" className={`${ICON} ${look}`}><IconArrowUp size={20} aria-hidden /></button>
              : <button type="button" onClick={() => void voice.start()} aria-label="Grabar nota de voz" className={`${ICON} text-muted hover:bg-ink/6 hover:text-ink`}><IconMicrophone size={20} aria-hidden /></button>}
          </div>
        )}
      </div>
    </form>
  );
}
