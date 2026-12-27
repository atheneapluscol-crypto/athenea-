'use client';
import { IconCheck, IconShare2 } from '@tabler/icons-react';
import { useState } from 'react';

/** En el celular abre el menú de compartir; en computador copia el enlace. */
export function Share({ title }: { title: string }) {
  const [done, setDone] = useState<string>();
  const share = async () => {
    const url = window.location.origin + window.location.pathname;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title, url }).catch(() => undefined); return; }
    const copied = await navigator.clipboard?.writeText(url).then(() => true, () => false);
    setDone(copied ? 'Enlace copiado' : 'Copia el enlace de la barra');
    setTimeout(() => setDone(undefined), 2200);
  };
  return (
    <button type="button" onClick={() => void share()} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-white/25 px-4 max-sm:px-2.5 text-[0.9375rem] font-medium text-white transition-colors duration-200 hover:border-white/60 hover:bg-white/8">
      {done === 'Enlace copiado' ? <IconCheck size={18} aria-hidden className="text-cyan" /> : <IconShare2 size={18} aria-hidden />}<span aria-live="polite" className={done ? '' : 'max-sm:sr-only'}>{done ?? 'Compartir'}</span>
    </button>
  );
}
