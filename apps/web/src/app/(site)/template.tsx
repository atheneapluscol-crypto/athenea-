'use client';
import { useEffect, useState, useSyncExternalStore, ViewTransition, type ReactNode } from 'react';

const phone = () => matchMedia('(width < 64rem) and (prefers-reduced-motion: no-preference)');
const change = (heard: () => void) => { const at = phone(); at.addEventListener('change', heard); return () => at.removeEventListener('change', heard); };
/** Si la primera página ya despertó: de ahí en adelante todas las arma el navegador, y desde el comienzo se sabe en qué pantalla se está. */
let awake = false;

/**
 * En celular se pasa de una pantalla a otra como en una app: la nueva entra desde la derecha; entre las de la barra, solo se funden.
 * En computador cambia y ya, sin `<ViewTransition>`: aunque no se vea nada, el navegador toma la foto de las dos páginas y el cambio se demora.
 */
export default function Screen({ children }: { children: ReactNode }) {
  const moves = useSyncExternalStore(change, () => phone().matches, () => false), look = moves ? { tab: 'screen-tab', default: 'screen' } : 'none';
  const [plain] = useState(() => awake && !phone().matches);
  useEffect(() => { awake = true; }, []);
  return plain ? <div>{children}</div> : <ViewTransition enter={look} exit={look} default="none"><div>{children}</div></ViewTransition>;
}
