'use client';
import { useState } from 'react';
import { NoPhoto, Photo } from './parts';

export function Gallery({ images, name, category }: { images: string[]; name: string; category: string }) {
  const [shown, setShown] = useState(0);
  const src = images[shown];
  return (
    <div className="relative isolate">
      {/* La misma imagen, desenfocada, tiñe la noche alrededor */}
      {src ? <span aria-hidden className="absolute -inset-6 -z-1 opacity-45 blur-3xl md:-inset-10"><Photo src={src} alt="" sizes="4rem" className="rounded-[3rem]" /></span> : null}
      <div className="relative aspect-square overflow-hidden rounded-3xl bg-night ring-1 ring-white/12">{src ? <Photo key={src} src={src} alt={name} eager sizes="(min-width: 1024px) 34rem, 100vw" /> : <NoPhoto category={category} />}</div>
      {images.length > 1 ? (
        <ul className="mt-3 flex flex-wrap gap-3">{images.map((thumb, i) => <li key={thumb}><button type="button" onClick={() => setShown(i)} aria-label={`Imagen ${i + 1} de ${images.length}`} aria-pressed={i === shown} className="relative block size-16 overflow-hidden rounded-xl bg-night-up opacity-60 transition-opacity duration-200 hover:opacity-100 aria-pressed:opacity-100 aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-cyan"><Photo src={thumb} alt="" sizes="4rem" /></button></li>)}</ul>
      ) : null}
    </div>
  );
}
