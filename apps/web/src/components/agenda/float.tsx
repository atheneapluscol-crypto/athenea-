'use client';
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { cx } from '../ui';

const GAP = 10;
/** Una tarjeta pegada a lo que se tocó. En celular sale desde abajo. `follow` cambia cuando lo tocado cambia de lugar. */
export function Float({ anchor, follow, label, onOutside, onClose, className, children }: { anchor: string; follow: string; label: string; onOutside: (target: Element) => void; onClose: () => void; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), latest = useRef({ onOutside, onClose });
  useEffect(() => { latest.current = { onOutside, onClose }; });
  useLayoutEffect(() => {
    const el = ref.current!;
    const place = () => {
      if (innerWidth < 640) { el.style.cssText = ''; return; }
      const at = document.querySelector(anchor)?.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, clamp = (n: number, max: number) => Math.max(GAP, Math.min(n, max - GAP));
      let left = (innerWidth - w) / 2, top = (innerHeight - h) / 2;
      if (at) {
        const right = at.right + GAP, before = at.left - GAP - w;
        if (right + w <= innerWidth - GAP || before >= GAP) { left = right + w <= innerWidth - GAP ? right : before; top = clamp(at.top - 16, innerHeight - h); } else { left = clamp(at.left + at.width / 2 - w / 2, innerWidth - w); top = at.bottom + GAP + h <= innerHeight ? at.bottom + GAP : clamp(at.top - GAP - h, innerHeight - h); }
      }
      el.style.left = `${left}px`; el.style.top = `${top}px`;
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(el); window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
    return () => { watch.disconnect(); window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [anchor, follow]);
  useEffect(() => {
    // Lo que se abre encima, como un aviso o una pregunta, no cuenta como afuera
    const outside = (e: PointerEvent) => { const target = e.target as Element; if (!ref.current?.contains(target) && !target.closest('dialog, [data-sonner-toaster]')) latest.current.onOutside(target); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) latest.current.onClose(); };
    document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', key); };
  }, []);
  return <div ref={ref} role="dialog" aria-label={label} className={cx('menu fixed z-30 rounded-2xl border border-line bg-sheet shadow-float max-sm:inset-x-0 max-sm:bottom-0 max-sm:rounded-b-none max-sm:shadow-[0_-12px_40px_-8px_oklch(0.24_0.045_262/0.28)]', className)}>{children}</div>;
}
