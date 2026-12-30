'use client';
import { stamp, type TranscriptLine } from '@athenea/contracts/transcript';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

/** Cuánto se queda quieta si alguien la mueve para leer otra parte, o apunta a una frase. */
const HANDS_OFF_MS = 6_000;

/**
 * Lo que se dice en el video, debajo de él. Sigue sola la frase que suena; tocar una lleva el video a ese momento.
 * `at`: el segundo por el que va, o -1 antes de empezar. Con el video quieto no cambia, y la lista se queda donde la hayan dejado.
 */
export function Transcript({ lines, at, onSeek }: { lines: TranscriptLine[]; at: number; onSeek: (at: number) => void }) {
  const list = useRef<HTMLOListElement>(null), moved = useRef(-HANDS_OFF_MS), shown = useRef(-1);
  const now = lines.findLastIndex((line) => line.at <= at);
  const hold = () => { moved.current = performance.now(); shown.current = -1; };
  // Si venía acomodándose, ahí se queda: la frase que se va a tocar no se corre de debajo del dedo
  const stop = () => { hold(); const box = list.current!; box.scrollTo({ top: box.scrollTop, behavior: 'instant' }); };
  useEffect(() => {
    const box = list.current!, line = box.children[now] as HTMLElement | undefined;
    if (!line || now === shown.current || performance.now() - moved.current < HANDS_OFF_MS) return;
    shown.current = now;
    box.scrollTo({ top: line.offsetTop - (box.clientHeight - line.offsetHeight) / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [now, at]);
  // Una sola parada al recorrer la página con el teclado, en la frase que suena; adentro, con las flechas, y la parada es donde se vaya
  const [focused, setFocused] = useState(-1), stopAt = focused < 0 ? Math.max(now, 0) : focused;
  const walk = (e: KeyboardEvent<HTMLOListElement>) => {
    const step = { ArrowDown: 'nextElementSibling', ArrowUp: 'previousElementSibling' }[e.key] as 'nextElementSibling' | 'previousElementSibling' | undefined;
    if (!step) return;
    e.preventDefault(); hold();
    (e.target as HTMLElement).closest('li')?.[step]?.querySelector('button')?.focus();
  };
  return (
    <section aria-labelledby="transcripcion" className="pt-4 text-left">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6"><h2 id="transcripcion" className="text-white">Transcripción</h2><p className="text-mist">Toca una frase para ir ahí</p></div>
      <ol ref={list} onWheel={hold} onTouchMove={hold} onPointerMove={hold} onPointerDown={stop} onKeyDown={walk} onBlur={() => setFocused(-1)} className="transcript">
        {lines.map((line, i) => (
          <li key={i}>
            <button type="button" aria-current={i === now || undefined} tabIndex={i === stopAt ? 0 : -1} onFocus={() => setFocused(i)} onClick={() => { moved.current = -HANDS_OFF_MS; onSeek(line.at); }} className="group grid w-full grid-cols-[3rem_1fr] rounded-lg px-2 py-1.5 text-left text-mist transition-colors duration-200 hover:text-white aria-current:bg-white/8 aria-current:text-white">
              <span className="tnum group-aria-current:text-cyan">{stamp(line.at)}</span><span className="text-pretty">{line.text}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
