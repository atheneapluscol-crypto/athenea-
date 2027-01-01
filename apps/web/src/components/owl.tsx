'use client';
import { useEffect, useId, useRef } from 'react';
import { wake, type Mood, type Near } from '@/lib/owl';
import { cx } from './ui';

const QUIET: Near = { over: false, down: false };
/** El búho de Atenea: el asistente en persona. Aquí está solo el dibujo; cómo se mueve está en `lib/owl.ts`. Toma el color del panel (`.owl` en globals.css). */
export function Owl({ mood, near = QUIET, className }: { mood: Mood; near?: Near; className?: string }) {
  const svg = useRef<SVGSVGElement>(null), owl = useRef<ReturnType<typeof wake>>(undefined), first = useRef(mood), id = useId(), paint = (name: string) => `url(#${id}${name})`;
  useEffect(() => { owl.current = wake(svg.current!, first.current); return () => owl.current!.sleep(); }, []);
  useEffect(() => { owl.current!.feel(mood); }, [mood]);
  useEffect(() => { owl.current!.near(near); }, [near]);
  const wing = <><path d="M0 -15C7 -14 11 -7 10.500 1C10.300 4 9.500 6.500 8 8.500C7.500 10.800 5.800 12.300 3.800 12.300C2.800 14.300 0.800 15.300 -1.200 14.600C-3.200 14.800 -5 13.600 -5.800 11.600C-8 10.800 -9 8.800 -9.200 6.500C-11.500 -1 -8 -14 0 -15Z" fill={paint('wing')} /><path d="M-4 -1q4 4 8 0M-3.500 5q3.500 3.500 7 0" fill="none" stroke="var(--owl-rim)" strokeWidth="1.600" strokeLinecap="round" opacity="0.5" /></>;
  return (
    <svg ref={svg} viewBox="0 0 120 120" aria-hidden className={cx('owl block overflow-visible', className)}>
      <defs>
        <radialGradient id={`${id}body`} gradientUnits="userSpaceOnUse" cx="60" cy="74" r="58"><stop offset="0" stopColor="var(--owl-core)" /><stop offset="0.5" stopColor="var(--owl-mid)" /><stop offset="0.82" stopColor="var(--owl-soft)" /><stop offset="1" stopColor="var(--owl-rim)" /></radialGradient>
        <linearGradient id={`${id}tuft`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--owl-core)" /><stop offset="1" stopColor="var(--owl-soft)" /></linearGradient>
        <linearGradient id={`${id}wing`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--owl-soft)" /><stop offset="1" stopColor="var(--owl-core)" /></linearGradient>
        <linearGradient id={`${id}eye`} x1="0" y1="0" x2="0" y2="1"><stop offset="0.3" stopColor="#fff" /><stop offset="1" stopColor="var(--owl-rim)" /></linearGradient>
        <radialGradient id={`${id}glow`}><stop offset="0" stopColor="var(--owl-light)" /><stop offset="1" stopColor="var(--owl-light)" stopOpacity="0" /></radialGradient>
        <linearGradient id={`${id}lid`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--owl-lid)" /><stop offset="1" stopColor="var(--color-night)" /></linearGradient>
      </defs>
      <g data-part="shadow"><ellipse rx="38" ry="4" fill="var(--color-night)" opacity="0.14" /></g>
      {[0, 1, 2].map((i) => <g key={i} data-part={`bit${i}`} opacity="0"><rect x="-2.6" y="-2.6" width="5.2" height="5.2" rx="1" fill="var(--owl-core)" /></g>)}
      <g data-part="body">
        <g data-part="tuftL"><path d="M24 50C22 38 17 29 11 22C10 20.500 11.500 19 13.500 19.300C28 20 42 22 54 30Z" fill={paint('tuft')} stroke={paint('tuft')} strokeWidth="3" strokeLinejoin="round" /></g>
        <g data-part="tuftR"><path d="M96 50C98 38 103 29 109 22C110 20.500 108.500 19 106.500 19.300C92 20 78 22 66 30Z" fill={paint('tuft')} stroke={paint('tuft')} strokeWidth="3" strokeLinejoin="round" /></g>
        <path d="M60 20C87 20 104 41 104 69C104 95 86 110 60 110C34 110 16 95 16 69C16 41 33 20 60 20Z" fill={paint('body')} />
        <path d="M45 84q4 4 8 0M56 84q4 4 8 0M67 84q4 4 8 0M50.500 92q4 4 8 0M61.500 92q4 4 8 0" fill="none" stroke="var(--owl-rim)" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
        <g data-part="glow"><ellipse cx="60" cy="80" rx="40" ry="24" fill={paint('glow')} /></g>
        <g data-part="face">
          <path d="M60 36C66 29 78 28 87 35C97 43 97 60 87 68C78 75 66 73 60 66C54 73 42 75 33 68C23 60 23 43 33 35C42 28 54 29 60 36Z" fill="var(--owl-rim)" opacity="0.26" />
          <g data-part="beak"><path d="M60 59.500C64 59.500 66 61.500 65 64.500C64 67.500 62 70.500 60 72C58 70.500 56 67.500 55 64.500C54 61.500 56 59.500 60 59.500Z" fill="var(--owl-beak)" /></g>
          {(['L', 'R'] as const).map((side) => (
            <g key={side} data-part={`eye${side}`}>
              <g data-part={`open${side}`}><ellipse rx="11" ry="12.500" fill={paint('eye')} /><g data-part={`pupil${side}`}><ellipse rx="6" ry="7.400" fill="var(--owl-lid)" /><circle cx="-1.900" cy="-2.800" r="2.100" fill="#fff" /></g></g>
              <g data-part={`arc${side}`} opacity="0"><path d="M-8.500 4Q0 -9 8.500 4" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" /></g>
            </g>
          ))}
        </g>
      </g>
      <g data-part="wingL">{wing}</g>
      <g data-part="laptop">
        <path d="M37 82H83C86 82 88 84 88.300 87L90 108H30L31.700 87C32 84 34 82 37 82Z" fill={paint('lid')} stroke="var(--owl-edge)" strokeWidth="1" />
        <rect x="20" y="106.500" width="80" height="6.500" rx="3.200" fill="var(--owl-lid)" stroke="var(--owl-edge)" strokeWidth="1" />
        <g data-part="plus"><path d="M60 89.500v11M54.500 95h11" stroke="var(--color-cyan)" strokeWidth="3.600" strokeLinecap="round" /></g>
      </g>
      <g data-part="lens" opacity="0">
        <path d="M10 10L20 20" stroke="var(--owl-lid)" strokeWidth="6" strokeLinecap="round" />
        <circle r="14" fill="#fff" fillOpacity="0.16" stroke="var(--owl-lid)" strokeWidth="3.600" /><path d="M-8 -4A9 9 0 0 1 -2 -8.800" fill="none" stroke="#fff" strokeWidth="2.200" strokeLinecap="round" />
      </g>
      <g data-part="wingR">{wing}</g>
    </svg>
  );
}
