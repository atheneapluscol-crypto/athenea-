'use client';
import type { SupportAttachment } from '@athenea/contracts';
import { IconMicrophone, IconPaperclip, IconPhoto, IconPlayerPause, IconPlayerPlay, IconPlayerStop, IconX } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { ApiError } from '@/lib/api';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const AUDIO_MIMES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'];

export function formatDuration(seconds: number): string {
  const whole = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function uploadSupportFile<T>(url: string, file: File, text: string): Promise<T> {
  const form = new FormData();
  form.append('file', file, file.name);
  if (text.trim()) form.append('text', text.trim());
  const res = await fetch(`/api${url}`, { method: 'POST', credentials: 'same-origin', body: form });
  if (!res.ok) {
    const body = await res.json().catch(() => null) as { message?: string } | null;
    throw new ApiError(res.status, body?.message || 'No se pudo subir el archivo.');
  }
  return res.json() as Promise<T>;
}

export function validatePickedFile(file: File): string | null {
  if (!file.size) return 'El archivo está vacío.';
  if (file.size > MAX_UPLOAD_BYTES) return 'El archivo supera el máximo de 5 MB.';
  if (!file.type.startsWith('image/') && !file.type.startsWith('audio/')) {
    return 'Solo puedes enviar imágenes o audios.';
  }
  return null;
}

export function useVoiceRecorder(onRecorded: (file: File) => void, onError: (msg: string) => void) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelledRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  const stopStream = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    recorderRef.current = null;
    setRecording(false);
    setSeconds(0);
  };

  useEffect(() => () => stopStream(), []);

  const start = async () => {
    if (recording) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onError('Tu navegador no permite grabar audio. Usa el botón de archivo para adjuntar uno.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = AUDIO_MIMES.find((m) => MediaRecorder.isTypeSupported(m));
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      streamRef.current = stream;
      recorderRef.current = recorder;
      chunksRef.current = [];
      cancelledRef.current = false;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const wasCancelled = cancelledRef.current;
        const blobType = (recorder.mimeType || mime || 'audio/webm').split(';')[0]!;
        const ext = blobType.includes('mp4') ? 'm4a' : blobType.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(chunksRef.current, { type: blobType });
        stopStream();
        if (!wasCancelled && blob.size > 0) {
          onRecorded(new File([blob], `audio-${Date.now()}.${ext}`, { type: blobType }));
        }
      };

      recorder.start();
      setRecording(true);
      setSeconds(0);
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch {
      stopStream();
      onError('Permite el acceso al micrófono para grabar una nota de voz.');
    }
  };

  const finish = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  };

  const cancel = () => {
    cancelledRef.current = true;
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    else stopStream();
  };

  return { recording, seconds, start, finish, cancel };
}

const AUDIO_PLAY_EVENT = 'athenea:audio-play';
const WAVE_BARS = 28;

/** Alturas deterministas (22%–96%) para mostrar una onda limpia sin decodificar el archivo antes de darle play. */
function waveformOf(seed: string): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < WAVE_BARS; i += 1) {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    const wave = 0.55 + 0.45 * Math.sin((i / WAVE_BARS) * Math.PI);
    const noise = ((h >>> 0) % 100) / 100;
    bars.push(Math.round((0.22 + noise * 0.74 * wave) * 100));
  }
  return bars;
}

function VoiceNotePlayer({ attachment, inverted }: { attachment: SupportAttachment; inverted: boolean }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const probedRef = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [failed, setFailed] = useState(false);
  const bars = waveformOf(attachment.id || attachment.url);

  useEffect(() => {
    const onOtherPlay = (event: Event) => {
      const playingId = (event as CustomEvent<string>).detail;
      if (playingId !== attachment.id) audioRef.current?.pause();
    };
    window.addEventListener(AUDIO_PLAY_EVENT, onOtherPlay);
    return () => window.removeEventListener(AUDIO_PLAY_EVENT, onOtherPlay);
  }, [attachment.id]);

  const syncDuration = () => {
    const el = audioRef.current;
    if (!el) return;
    if (Number.isFinite(el.duration) && el.duration > 0) {
      setDuration(el.duration);
      if (probedRef.current) {
        probedRef.current = false;
        el.currentTime = 0;
        setCurrentTime(0);
      }
      return;
    }
    if (el.duration === Infinity && !probedRef.current) {
      probedRef.current = true;
      el.currentTime = 1e101;
    }
  };

  const toggle = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      setFailed(false);
      window.dispatchEvent(new CustomEvent(AUDIO_PLAY_EVENT, { detail: attachment.id }));
      try {
        await el.play();
      } catch (err) {
        const name = err instanceof DOMException ? err.name : '';
        if (name !== 'AbortError' && name !== 'NotAllowedError') setFailed(true);
      }
    } else {
      el.pause();
    }
  };

  const seek = (next: number) => {
    const el = audioRef.current;
    if (!el || !duration) return;
    el.currentTime = next;
    setCurrentTime(next);
  };

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const shownTime = playing || currentTime > 0 ? currentTime : duration;

  return (
    <div className="flex w-56 max-w-full items-center gap-3 py-0.5 sm:w-64">
      {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- notas de voz enviadas en vivo sin subtítulos previos */}
      <audio
        ref={audioRef}
        preload="metadata"
        src={attachment.url}
        onLoadedMetadata={syncDuration}
        onDurationChange={syncDuration}
        onTimeUpdate={() => {
          const el = audioRef.current;
          if (!el) return;
          if (probedRef.current && Number.isFinite(el.duration) && el.duration > 0) {
            syncDuration();
            return;
          }
          setCurrentTime(el.currentTime);
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onError={() => setFailed(true)}
      />

      <button
        type="button"
        onClick={() => void toggle()}
        aria-label={playing ? 'Pausar nota de voz' : 'Reproducir nota de voz'}
        className={`grid size-9 shrink-0 place-items-center rounded-full transition-[background-color,transform] active:scale-95 ${
          inverted ? 'bg-current/15 text-current hover:bg-current/25' : 'bg-brand text-sheet hover:opacity-90'
        }`}
      >
        {playing ? (
          <IconPlayerPause size={16} className="fill-current" aria-hidden />
        ) : (
          <IconPlayerPlay size={16} className="translate-x-[1px] fill-current" aria-hidden />
        )}
      </button>

      <div className="relative flex h-7 min-w-0 flex-1 items-center">
        <div className="flex h-full w-full items-center gap-[2px]" aria-hidden>
          {bars.map((height, i) => {
            const passed = duration > 0 && (i + 0.5) / bars.length <= progress;
            return (
              <span
                key={i}
                style={{ height: `${height}%` }}
                className={`flex-1 rounded-full transition-colors ${
                  passed
                    ? (inverted ? 'bg-current' : 'bg-brand')
                    : (inverted ? 'bg-current/30' : 'bg-line-strong')
                }`}
              />
            );
          })}
        </div>
        <input
          type="range"
          min={0}
          max={duration || 1}
          step={0.05}
          value={Math.min(currentTime, duration || 1)}
          disabled={!duration}
          aria-label="Posición de la nota de voz"
          onChange={(e) => seek(Number(e.target.value))}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
        />
      </div>

      <span className={`tnum w-9 shrink-0 text-right text-sm font-medium ${inverted ? 'text-current/85' : 'text-muted'}`}>
        {failed ? 'Error' : formatDuration(shownTime)}
      </span>
    </div>
  );
}

export function AttachmentList({ items, inverted = false }: { items?: SupportAttachment[]; inverted?: boolean }) {
  if (!items?.length) return null;
  return (
    <div className="mt-1.5 flex flex-col gap-2 first:mt-0">
      {items.map((att) => (
        att.kind === 'image' ? (
          <a
            key={att.id}
            href={att.url}
            target="_blank"
            rel="noopener noreferrer"
            className="block overflow-hidden rounded-2xl"
          >
            <img
              src={att.url}
              alt={att.name}
              loading="lazy"
              className="max-h-64 w-auto max-w-[17rem] rounded-2xl object-cover"
            />
          </a>
        ) : (
          <VoiceNotePlayer key={att.id} attachment={att} inverted={inverted} />
        )
      ))}
    </div>
  );
}

export function StagedAttachment({ file, onClear }: { file: File; onClear: () => void }) {
  const isImage = file.type.startsWith('image/');
  return (
    <div className="mb-2 flex items-center gap-2 rounded-xl bg-wash px-3 py-1.5 text-sm text-ink">
      {isImage ? <IconPhoto size={16} className="shrink-0 text-brand" aria-hidden /> : <IconMicrophone size={16} className="shrink-0 text-brand" aria-hidden />}
      <span className="min-w-0 flex-1 truncate">{file.name}</span>
      <span className="tnum shrink-0 text-muted">{formatSize(file.size)}</span>
      <button
        type="button"
        onClick={onClear}
        aria-label="Quitar archivo"
        className="grid size-6 shrink-0 place-items-center rounded-full text-muted hover:bg-white hover:text-ink"
      >
        <IconX size={16} aria-hidden />
      </button>
    </div>
  );
}

export function MediaButtons({
  disabled,
  recording,
  seconds,
  onPick,
  onRecordStart,
  onRecordFinish,
  onRecordCancel,
}: {
  disabled: boolean;
  recording: boolean;
  seconds: number;
  onPick: (file: File) => void;
  onRecordStart: () => void;
  onRecordFinish: () => void;
  onRecordCancel: () => void;
}) {
  const imageInput = useRef<HTMLInputElement>(null);
  const audioInput = useRef<HTMLInputElement>(null);

  if (recording) {
    return (
      <div className="flex shrink-0 items-center gap-1.5">
        <span className="tnum flex items-center gap-1.5 rounded-full bg-bad-wash px-2.5 py-1 text-sm font-medium text-bad">
          <span className="size-2 rounded-full bg-bad" aria-hidden />
          {formatDuration(seconds)}
        </span>
        <button
          type="button"
          onClick={onRecordCancel}
          aria-label="Cancelar grabación"
          title="Cancelar"
          className="grid size-9 place-items-center rounded-xl text-muted hover:bg-wash hover:text-ink"
        >
          <IconX size={20} aria-hidden />
        </button>
        <button
          type="button"
          onClick={onRecordFinish}
          aria-label="Detener y adjuntar audio"
          title="Listo"
          className="grid size-9 place-items-center rounded-xl bg-bad text-white hover:opacity-90"
        >
          <IconPlayerStop size={20} aria-hidden />
        </button>
      </div>
    );
  }

  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <input
        ref={imageInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = '';
          if (picked) onPick(picked);
        }}
      />
      <input
        ref={audioInput}
        type="file"
        accept="audio/webm,audio/ogg,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav"
        hidden
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = '';
          if (picked) onPick(picked);
        }}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => imageInput.current?.click()}
        aria-label="Adjuntar imagen"
        title="Imagen"
        className="grid size-9 place-items-center rounded-xl text-muted transition-colors hover:bg-wash hover:text-ink disabled:opacity-40"
      >
        <IconPhoto size={20} aria-hidden />
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => audioInput.current?.click()}
        aria-label="Adjuntar archivo de audio"
        title="Subir audio"
        className="grid size-9 place-items-center rounded-xl text-muted transition-colors hover:bg-wash hover:text-ink disabled:opacity-40"
      >
        <IconPaperclip size={20} aria-hidden />
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={onRecordStart}
        aria-label="Grabar nota de voz"
        title="Nota de voz"
        className="grid size-9 place-items-center rounded-xl text-muted transition-colors hover:bg-wash hover:text-ink disabled:opacity-40"
      >
        <IconMicrophone size={20} aria-hidden />
      </button>
    </div>
  );
}
