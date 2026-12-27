import Link from 'next/link';
import { Message } from '@/components/site/message';
import { siteButton } from '@/components/site/parts';

export default function NotFound() {
  return <Message title="Esta página ya no está" text="Puede que el producto haya cambiado de nombre o ya no se venda."><Link href="/catalogo" className={siteButton('cyan')}>Ver catálogo</Link><Link href="/" className={siteButton('outline-dark')}>Ir al inicio</Link></Message>;
}
