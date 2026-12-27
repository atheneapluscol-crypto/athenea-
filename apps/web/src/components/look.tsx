'use client';
import { useEffect } from 'react';
import { BOOT, undress, wear, worn } from '@/lib/taste';

/** Tema, color y tamaño del panel. Antes de entrar se usa lo último que se vio en este equipo. */
export function Look() {
  useEffect(() => {
    const dark = matchMedia('(prefers-color-scheme: dark)'), dress = () => { const last = worn(); if (last) wear(last); };
    dress(); dark.addEventListener('change', dress);
    return () => { dark.removeEventListener('change', dress); undress(); };
  }, []);
  return <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: BOOT }} />;
}
