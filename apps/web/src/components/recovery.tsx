'use client';
import { useEffect, useState } from 'react';
import { failure, mayReload, reloadWhenUp } from '@/lib/recovery';

/**
 * Cuando la página se cae en el navegador. Lo más común es un archivo que no llegó, por un corte de internet
 * o porque se publicó otra versión: el navegador recuerda ese fallo y solo una recarga completa lo arregla.
 * Por eso se recarga sola una vez, y el botón también recarga.
 */
export function useRecovery(error: Error & { digest?: string }) {
  const [busy, setBusy] = useState(true);
  const retry = () => { setBusy(true); void reloadWhenUp().then((ok) => { if (!ok) setBusy(false); }); };
  useEffect(() => {
    navigator.sendBeacon?.('/fallo', failure(error, window.location.pathname));
    if (mayReload(() => window.sessionStorage)) retry(); else setBusy(false);
  }, [error]);
  return { busy, retry };
}
