'use client';
import { useEffect, useState } from 'react';
import { attention } from '@/lib/copy';
import type { Site } from '@/lib/types';

/** Depende de la hora de quien mira y la página se guarda ya hecha: por eso se calcula en el navegador. */
export function Attention({ hours }: { hours: Site['contact']['hours'] }) {
  const [state, setState] = useState<ReturnType<typeof attention> | null>(null);
  useEffect(() => {
    const update = () => setState(attention(hours, new Date()));
    update();
    const timer = setInterval(update, 60_000);
    return () => clearInterval(timer);
  }, [hours]);
  return <p className="flex min-h-6 items-center gap-2.5 text-white">{state ? <><span aria-hidden className={`size-2 rounded-full ${state.open ? 'bg-cyan' : 'bg-white/35'}`} />{state.text}</> : null}</p>;
}
