'use client';
import { useRecovery } from '@/components/recovery';
import { Message } from '@/components/site/message';
import { siteButton } from '@/components/site/parts';

export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  const { busy, retry } = useRecovery(error);
  if (busy) return <Message title="Un momento" text="Estamos volviendo a cargar la página."><span role="status" className="sr-only">Cargando</span></Message>;
  return <Message title="Algo falló de nuestro lado" text="Intenta de nuevo en un momento."><button type="button" onClick={retry} className={siteButton('cyan')}>Intentar de nuevo</button></Message>;
}
