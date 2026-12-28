'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { preload } from 'react-dom';
import { upcoming } from '@/lib/ahead';
import { MAIN_PHOTO } from './gallery';

/** Lo que alguien tiene que quedarse mirando un producto para adelantarle la ficha: el que solo pasa de largo no cuesta nada. */
const LOOKING_MS = 400;

/** La ficha de un producto empieza a llegar antes de que la pidan: cuando se suelta el clic, ya está. Uno solo para todo el sitio. */
export function Ahead() {
  const router = useRouter(), path = usePathname();
  // Al acercarse, con el cursor, el dedo o el teclado: la ficha y su foto grande
  useEffect(() => {
    const go = (e: Event) => {
      const next = upcoming(e.target);
      if (!next) return;
      router.prefetch(next.href, { kind: 'full' });
      if (next.photo) preload(next.photo.src, { as: 'image', type: 'image/avif', imageSrcSet: next.photo.srcSet, imageSizes: MAIN_PHOTO, fetchPriority: 'high' });
    };
    const moments = ['pointerover', 'touchstart', 'focusin'];
    for (const name of moments) document.addEventListener(name, go, { passive: true });
    return () => { for (const name of moments) document.removeEventListener(name, go); };
  }, [router]);
  // Sin cursor nadie avisa que se acerca: la ficha (8 KB, sin su foto) se adelanta de lo que está mirando
  useEffect(() => {
    if (matchMedia('(hover: hover)').matches || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const waits = new Map<Element, ReturnType<typeof setTimeout>>();
    const watch = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        clearTimeout(waits.get(target));
        if (isIntersecting) waits.set(target, setTimeout(() => { watch.unobserve(target); router.prefetch(target.getAttribute('href')!, { kind: 'full' }); }, LOOKING_MS));
      }
    }, { threshold: 0.5 });
    for (const link of document.querySelectorAll('#contenido a[href^="/producto/"]')) watch.observe(link);
    return () => { watch.disconnect(); for (const wait of waits.values()) clearTimeout(wait); };
  }, [path, router]);
  return null;
}
