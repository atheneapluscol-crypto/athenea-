'use client';
import { useSyncExternalStore, ViewTransition, type ReactNode } from 'react';

const phone = () => matchMedia('(width < 64rem) and (prefers-reduced-motion: no-preference)');
const change = (heard: () => void) => { const at = phone(); at.addEventListener('change', heard); return () => at.removeEventListener('change', heard); };

/** En celular se pasa de una pantalla a otra como en una app: la nueva entra desde la derecha; entre las de la barra, solo se funden. En computador cambia y ya. */
export default function Screen({ children }: { children: ReactNode }) {
  const moves = useSyncExternalStore(change, () => phone().matches, () => false), look = moves ? { tab: 'screen-tab', default: 'screen' } : 'none';
  return <ViewTransition enter={look} exit={look} default="none"><div>{children}</div></ViewTransition>;
}
