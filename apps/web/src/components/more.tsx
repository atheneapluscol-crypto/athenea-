'use client';
import { useEffect, useRef, type RefObject } from 'react';
import { Button } from './ui';

interface Pages { hasNextPage: boolean; isFetchingNextPage: boolean; isFetchNextPageError: boolean; fetchNextPage: () => unknown }

/**
 * Pide lo que sigue poco antes de llegar al final. Si falla, se detiene y queda a un toque: volver a pedir solo sería
 * insistir decenas de veces por segundo, que es justo lo que el servidor rechaza.
 */
export function More({ list, root }: { list: Pages; root?: RefObject<HTMLElement | null> }) {
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError: failed, fetchNextPage } = list;
  const mark = useRef<HTMLSpanElement>(null), latest = useRef(fetchNextPage), when = hasNextPage && !isFetchingNextPage && !failed;
  useEffect(() => { latest.current = fetchNextPage; });
  useEffect(() => {
    if (!when || !mark.current) return;
    const watch = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) void latest.current(); }, { root: root?.current, rootMargin: '600px 0px' });
    watch.observe(mark.current);
    return () => watch.disconnect();
  }, [when, root]);
  return (
    <>
      <span ref={mark} aria-hidden className="block h-px" />
      {failed && !isFetchingNextPage ? <div role="alert" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 py-4 text-muted">No se pudo cargar lo que sigue<Button size="sm" onClick={() => void fetchNextPage()}>Reintentar</Button></div> : null}
    </>
  );
}
