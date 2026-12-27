import type { Metadata } from 'next';
import { Glyph } from '@/components/site/glyphs';
import { PageHead, Wrap } from '@/components/site/parts';
import { ReferralForm } from '@/components/site/referral';

export const metadata: Metadata = { title: 'Registra un referido', alternates: { canonical: '/referidos' }, description: 'Presenta a alguien que quiere vender con ATHENEA+. Sin cuenta y con un código para hacerle seguimiento.' };

const STEPS = [
  ['Déjanos los datos', 'Los tuyos y los de la persona que quiere vender. No necesitas cuenta.'],
  ['Recibe tu código', 'Con él sabemos que llegó por ti, y puedes preguntar cómo va.'],
  ['Nosotros la contactamos', 'Le escribimos por WhatsApp y la acompañamos para que empiece.'],
] as const;

export default function ReferralPage() {
  return (
    <>
      <PageHead title="Registra un referido" description="Presenta a alguien que quiere vender con ATHENEA+." aside={<Glyph piece="network" className="w-40 lg:w-48" />} />
      <Wrap className="grid gap-x-5 gap-y-14 py-12 md:py-20 lg:grid-cols-3">
        <div className="order-2 lg:order-none lg:col-span-2 lg:pr-16"><ReferralForm /></div>
        <aside aria-label="Cómo funciona" className="order-1 self-start max-lg:hidden lg:order-none">
          <ol className="divide-y divide-line border-y border-line">{STEPS.map(([title, text]) => <li key={title} className="py-6"><h2 className="font-display text-item">{title}</h2><p className="mt-2 text-pretty text-text">{text}</p></li>)}</ol>
        </aside>
      </Wrap>
    </>
  );
}
