'use client';
import { useRecovery } from '@/components/recovery';
import { Button } from '@/components/ui';

export default function PanelError({ error }: { error: Error & { digest?: string } }) {
  const { busy, retry } = useRecovery(error);
  return (
    <div className="grid min-h-[60dvh] place-content-center justify-items-center gap-1.5 p-6 text-center">
      <h1 className="text-xl">{busy ? 'Un momento' : 'Esta pantalla no abrió'}</h1>
      <p className="max-w-[44ch] text-muted">{busy ? 'Estamos volviendo a cargar el panel.' : 'Lo que ya guardaste está a salvo. Revisa tu conexión e intenta de nuevo.'}</p>
      {busy ? null : <Button variant="primary" className="mt-4" onClick={retry}>Intentar de nuevo</Button>}
    </div>
  );
}
