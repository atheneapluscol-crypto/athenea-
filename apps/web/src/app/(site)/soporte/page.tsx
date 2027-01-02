import type { Metadata } from 'next';
import { SupportChat } from '@/components/site/support-chat';

export const metadata: Metadata = {
  title: 'Soporte | ATHENEA+',
  description: 'Canal integrado de soporte y seguimiento de pedidos con tu número de documento.',
};

export default function SoportePage() {
  return (
    <section className="support-page tile-night bg-night">
      <SupportChat open mode="page" />
    </section>
  );
}
