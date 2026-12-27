'use client';
import { useEffect, useRef, type RefObject } from 'react';

/** Pide lo que sigue poco antes de llegar al final. */
export function More({ when, load, root }: { when: boolean; load: () => void; root?: RefObject<HTMLElement | null> }) {
  const mark = useRef<HTMLSpanElement>(null), latest = useRef(load);
  useEffect(() => { latest.current = load; });
  useEffect(() => {
    if (!when || !mark.current) return;
    const watch = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) latest.current(); }, { root: root?.current, rootMargin: '600px 0px' });
    watch.observe(mark.current);
    return () => watch.disconnect();
  }, [when, root]);
  return <span ref={mark} aria-hidden className="block h-px" />;
}
