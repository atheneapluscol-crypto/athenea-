import type { Metadata } from 'next';
import { SupportChat } from '@/components/site/support-chat';

export const metadata: Metadata = {
  title: 'Soporte | ATHENEA+',
  description: 'Escríbenos y sigue tus pedidos en un solo lugar.',
};

export default function SoportePage() {
  return (
    <section className="support-page tile-night bg-night">
      <SupportChat open mode="page" />
    </section>
  );
}
