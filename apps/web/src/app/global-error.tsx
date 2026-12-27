'use client';
import { useRecovery } from '@/components/recovery';
import './globals.css';

/** Último recurso: cuando falla hasta el marco de la página. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  const { busy, retry } = useRecovery(error);
  return (
    <html lang="es-CO">
      <body className="grid min-h-dvh place-content-center justify-items-center bg-night px-5 text-center text-mist">
        <title>ATHENEA+</title>
        <h1 className="text-3xl text-white">{busy ? 'Un momento' : 'Algo falló de nuestro lado'}</h1>
        <p className="mt-3">{busy ? 'Estamos volviendo a cargar la página.' : 'Intenta de nuevo en un momento.'}</p>
        {busy ? null : <button type="button" onClick={retry} className="mt-7 h-12 rounded-full bg-cyan px-6 font-medium text-night">Intentar de nuevo</button>}
      </body>
    </html>
  );
}
