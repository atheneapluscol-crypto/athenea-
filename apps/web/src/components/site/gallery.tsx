'use client';
import { useState } from 'react';
import { seenPhoto } from '@/lib/ahead';
import { NoPhoto, Photo } from './parts';

export const MAIN_PHOTO = '(min-width: 1024px) 34rem, 100vw';

export function Gallery({ images, name, category }: { images: string[]; name: string; category: string }) {
  const [shown, setShown] = useState(0);
  const src = images[shown];
  const [first] = useState(() => seenPhoto(images[0]));
  return (
    <div className="relative isolate">
      {/* La misma imagen, ampliada y desenfocada: sus colores iluminan la noche alrededor */}
      {src ? <span aria-hidden className="absolute inset-0 -z-1 scale-[1.08] opacity-40 blur-[56px] saturate-125"><Photo src={src} alt="" sizes="4rem" upTo={160} className="scale-[1.35] rounded-[4rem]" /></span> : null}
      {/* Y su reflejo, como puesta sobre un vidrio */}
      {src && images.length === 1 ? <span aria-hidden className="absolute inset-x-0 top-full mt-1.5 hidden h-14 overflow-hidden rounded-t-3xl opacity-45 [mask-image:linear-gradient(#000,transparent_95%)] lg:block"><span className="absolute inset-x-0 top-0 block aspect-square -scale-y-100"><Photo src={src} alt="" sizes={MAIN_PHOTO} /></span></span> : null}
      <div className="relative aspect-square overflow-hidden rounded-3xl bg-night ring-1 ring-white/12">{src ? <Photo key={src} src={src} alt={name} eager under={shown ? undefined : first} sizes={MAIN_PHOTO} /> : <NoPhoto category={category} />}</div>
      {images.length > 1 ? (
        <ul className="mt-3 flex flex-wrap gap-3">{images.map((thumb, i) => <li key={thumb}><button type="button" onClick={() => setShown(i)} aria-label={`Imagen ${i + 1} de ${images.length}`} aria-pressed={i === shown} className="relative block size-16 overflow-hidden rounded-xl bg-night-up opacity-60 transition-opacity duration-200 hover:opacity-100 aria-pressed:opacity-100 aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-cyan"><Photo src={thumb} alt="" sizes="4rem" upTo={320} /></button></li>)}</ul>
      ) : null}
    </div>
  );
}
