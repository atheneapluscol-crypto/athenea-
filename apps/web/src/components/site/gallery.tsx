'use client';
import { useState } from 'react';
import { NoPhoto, Photo } from './parts';

export function Gallery({ images, name }: { images: string[]; name: string }) {
  const [shown, setShown] = useState(0);
  return (
    <div>
      <div className="relative aspect-square overflow-hidden rounded-3xl bg-ice">{images[shown] ? <Photo key={shown} src={images[shown]} alt={name} eager sizes="(min-width: 1024px) 38rem, 100vw" /> : <NoPhoto />}</div>
      {images.length > 1 ? (
        <ul className="mt-3 flex flex-wrap gap-3">{images.map((src, i) => <li key={src}><button type="button" onClick={() => setShown(i)} aria-label={`Imagen ${i + 1} de ${images.length}`} aria-pressed={i === shown} className="relative block size-16 overflow-hidden rounded-xl bg-ice opacity-60 transition-opacity duration-200 hover:opacity-100 aria-pressed:opacity-100 aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-ink"><Photo src={src} alt="" sizes="4rem" /></button></li>)}</ul>
      ) : null}
    </div>
  );
}
