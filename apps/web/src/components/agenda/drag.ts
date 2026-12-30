'use client';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from 'react';

export interface Point { x: number; y: number }
interface Drag<G> {
  /** Cada vez que se mueve, y también cuando la lista se corre sola bajo el cursor. */
  onMove: (grip: G, at: Point) => void;
  onDrop: (grip: G) => void;
  onCancel: () => void;
  /** Lo que se corre solo al llegar al borde. */
  edges?: () => { box: HTMLElement; top: number; bottom: number } | null;
}
const HOLD = 350, EDGE = 40, STEP = 9;

/** Arrastrar con mouse, lápiz o dedo. Con el dedo hay que dejarlo quieto un momento: así la página se puede seguir desplazando. Escape cancela. */
export function usePointerDrag<G>(drag: Drag<G>) {
  const latest = useRef(drag), active = useRef(false), stop = useRef<() => void>(undefined);
  useEffect(() => { latest.current = drag; });
  useEffect(() => {
    // Tiene que estar desde antes de tocar: el que se agrega a mitad del gesto, el iPhone lo ignora
    const hold = (e: TouchEvent) => { if (active.current && e.cancelable) e.preventDefault(); };
    document.addEventListener('touchmove', hold, { passive: false });
    return () => { document.removeEventListener('touchmove', hold); stop.current?.(); };
  }, []);
  return useCallback((e: ReactPointerEvent, grip: G) => {
    if (e.button !== 0 || !e.isPrimary) return;
    stop.current?.();
    const origin = { x: e.clientX, y: e.clientY }, touch = e.pointerType === 'touch';
    let at = origin, frame = 0, inside = false;
    const move = () => latest.current.onMove(grip, at);
    const glide = () => {
      const edges = latest.current.edges?.();
      if (edges) {
        const by = at.y < edges.top + EDGE ? -STEP : at.y > edges.bottom - EDGE ? STEP : 0, was = edges.box.scrollTop;
        // Lo que se saca de la franja de arriba no corre la lista hasta que entra en ella
        inside ||= !by;
        if (by && inside) { edges.box.scrollTop += by; if (edges.box.scrollTop !== was) move(); }
      }
      frame = requestAnimationFrame(glide);
    };
    const begin = () => { active.current = true; document.documentElement.dataset.dragging = ''; if (touch) navigator.vibrate?.(12); move(); frame = requestAnimationFrame(glide); };
    const timer = touch ? setTimeout(begin, HOLD) : undefined;
    const end = () => {
      clearTimeout(timer); cancelAnimationFrame(frame); active.current = false; delete document.documentElement.dataset.dragging; stop.current = undefined;
      window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onLost); window.removeEventListener('keydown', onKey, true); window.removeEventListener('contextmenu', onMenu);
    };
    const onMove = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      at = { x: m.clientX, y: m.clientY };
      if (active.current) return move();
      const far = Math.hypot(at.x - origin.x, at.y - origin.y);
      if (touch) { if (far > 8) end(); } else if (far > 4) begin();
    };
    const onUp = (u: PointerEvent) => {
      if (u.pointerId !== e.pointerId) return;
      const was = active.current;
      end();
      if (!was) return;
      swallowClick();
      latest.current.onDrop(grip);
    };
    const onCancel = () => { const was = active.current; end(); if (was) latest.current.onCancel(); };
    // Otro dedo que se levanta no suelta lo que lleva este
    const onLost = (c: PointerEvent) => { if (c.pointerId === e.pointerId) onCancel(); };
    const onKey = (k: KeyboardEvent) => { if (k.key === 'Escape' && active.current) { k.preventDefault(); k.stopPropagation(); onCancel(); swallowClick(true); } };
    const onMenu = (m: Event) => { if (touch) m.preventDefault(); };
    stop.current = onCancel;
    window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onLost); window.addEventListener('keydown', onKey, true); window.addEventListener('contextmenu', onMenu);
  }, []);
}
/** Al soltar, el navegador manda además un clic: ese no cuenta. */
function swallowClick(untilUp = false) {
  const eat = (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); };
  const off = () => setTimeout(() => window.removeEventListener('click', eat, true));
  window.addEventListener('click', eat, true);
  if (untilUp) window.addEventListener('pointerup', off, { once: true }); else off();
}

/** La casilla que queda debajo del punto. */
export const under = (cells: Iterable<Element> | undefined, { x, y }: Point, onlyX = false) => [...(cells ?? [])].find((cell) => { const r = cell.getBoundingClientRect(); return x >= r.left && x < r.right && (onlyX || (y >= r.top && y < r.bottom)); }) as HTMLElement | undefined;

export function useMedia(text: string): boolean {
  return useSyncExternalStore(useCallback((changed) => { const m = matchMedia(text); m.addEventListener('change', changed); return () => m.removeEventListener('change', changed); }, [text]), () => matchMedia(text).matches, () => false);
}
/** La hora, que avanza sola. */
export function useNow(every = 20_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now()), timer = setInterval(tick, every);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [every]);
  return now;
}
