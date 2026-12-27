'use client';
import { useEffect } from 'react';
import { imageRetry } from '@/lib/image-retry';

/** Uno solo para todas las fotos del sitio: sus avisos se escuchan desde el documento. */
export function ImageRetry() {
  useEffect(() => {
    const retry = imageRetry();
    const failed = (e: Event) => { if (e.target instanceof HTMLImageElement) retry.failed(e.target); };
    const arrived = (e: Event) => { if (e.target instanceof HTMLImageElement) retry.arrived(e.target); };
    // Las que fallaron antes de que la página despertara, o mientras no había internet
    const missing = () => { retry.forget(); for (const img of document.images) if (img.currentSrc && img.complete && !img.naturalWidth) retry.failed(img); };
    missing();
    document.addEventListener('error', failed, true);
    document.addEventListener('load', arrived, true);
    window.addEventListener('online', missing);
    return () => { document.removeEventListener('error', failed, true); document.removeEventListener('load', arrived, true); window.removeEventListener('online', missing); };
  }, []);
  return null;
}
