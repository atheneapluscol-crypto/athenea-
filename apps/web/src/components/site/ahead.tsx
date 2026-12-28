'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { preload } from 'react-dom';
import { PAGES, searching, upcoming } from '@/lib/ahead';
import { MAIN_PHOTO } from './gallery';

/** Lo que alguien tiene que quedarse mirando un enlace para adelantarle su página: el que solo pasa de largo no cuesta nada. */
const LOOKING_MS = 400;
/** La pausa al escribir después de la cual vale la pena ir buscando. */
const TYPING_MS = 200;

/** Las listas y las fichas llegan antes de que las pidan: cuando se suelta el clic, ya están. Uno solo para todo el sitio. */
export function Ahead() {
  const router = useRouter(), path = usePathname();
  // Al acercarse, con el cursor, el dedo o el teclado: la página y, si es una ficha, su foto grande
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
  // Mientras se escribe en el buscador: al enviar, los resultados ya llegaron
  useEffect(() => {
    let wait: ReturnType<typeof setTimeout>;
    const type = ({ target }: Event) => { clearTimeout(wait); const href = searching(target); if (href) wait = setTimeout(() => router.prefetch(href, { kind: 'full' }), TYPING_MS); };
    document.addEventListener('input', type, { passive: true });
    return () => { clearTimeout(wait); document.removeEventListener('input', type); };
  }, [router]);
  // Y sin acercarse: lo que está a la vista, cuando la página actual ya terminó de cargar. Una pesa unos 10 KB
  useEffect(() => {
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const waits = new Map<Element, ReturnType<typeof setTimeout>>();
    const watch = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        clearTimeout(waits.get(target));
        if (isIntersecting) waits.set(target, setTimeout(() => { watch.unobserve(target); router.prefetch(target.getAttribute('href')!, { kind: 'full' }); }, LOOKING_MS));
      }
    }, { threshold: 0.5 });
    const start = () => { for (const link of document.querySelectorAll(`#contenido :is(${PAGES})`)) watch.observe(link); };
    if (document.readyState === 'complete') start(); else addEventListener('load', start, { once: true });
    return () => { removeEventListener('load', start); watch.disconnect(); for (const wait of waits.values()) clearTimeout(wait); };
  }, [path, router]);
  return null;
}
