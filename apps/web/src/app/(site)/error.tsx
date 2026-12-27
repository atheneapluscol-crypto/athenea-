'use client';
import { Message } from '@/components/site/message';
import { siteButton } from '@/components/site/parts';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <Message title="Algo falló de nuestro lado" text="Intenta de nuevo en un momento."><button type="button" onClick={reset} className={siteButton('cyan')}>Intentar de nuevo</button></Message>;
}
