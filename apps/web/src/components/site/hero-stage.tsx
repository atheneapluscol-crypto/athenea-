'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';

let played = false;

/**
 * La animación es CSS y arranca con el primer pintado. Aquí solo va lo que CSS no puede:
 * no repetirla al volver a la portada desde otra página, esperar si la pestaña abrió en
 * segundo plano, detener la portada cuando no se ve y dar profundidad con el puntero.
 */
export function HeroStage({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const [still] = useState(() => played);
  const [run, setRun] = useState(0);

  useEffect(() => {
    played = true;
    if (!document.hidden) return;
    const start = () => { if (!document.hidden) { setRun(1); document.removeEventListener('visibilitychange', start); } };
    document.addEventListener('visibilitychange', start);
    return () => document.removeEventListener('visibilitychange', start);
  }, []);

  // Fuera de la pantalla no hay nada que animar: se congela y sigue donde iba al volver
  useEffect(() => {
    const node = ref.current!;
    const watch = new IntersectionObserver(([entry]) => node.toggleAttribute('data-away', !entry!.isIntersecting));
    watch.observe(node);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    const node = ref.current;
    if (!node || !matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches) return;
    let frame = 0, x = 0, y = 0, toX = 0, toY = 0;
    const step = () => {
      x += (toX - x) * 0.08; y += (toY - y) * 0.08;
      node.style.setProperty('--px', x.toFixed(3)); node.style.setProperty('--py', y.toFixed(3));
      frame = Math.abs(toX - x) + Math.abs(toY - y) > 0.004 ? requestAnimationFrame(step) : 0;
    };
    const aim = (nextX: number, nextY: number) => { toX = nextX; toY = nextY; frame ||= requestAnimationFrame(step); };
    const move = (e: PointerEvent) => { const box = node.getBoundingClientRect(); aim(((e.clientX - box.left) / box.width - 0.5) * 2, ((e.clientY - box.top) / box.height - 0.5) * 2); };
    const leave = () => aim(0, 0);
    node.addEventListener('pointermove', move); node.addEventListener('pointerleave', leave);
    return () => { cancelAnimationFrame(frame); node.removeEventListener('pointermove', move); node.removeEventListener('pointerleave', leave); };
  }, []);

  return <section ref={ref} id="portada" className={`hero${still ? ' still' : ''}`}><div key={run} className="contents">{children}</div></section>;
}
