import type { Metadata } from 'next';
import { Glyph } from '@/components/site/glyphs';
import { headline, Wrap } from '@/components/site/parts';
import { ReferralForm } from '@/components/site/referral';
import { REFERRAL_BONUS } from '@/lib/format';

export const metadata: Metadata = { title: 'Registra un referido', alternates: { canonical: '/referidos' }, description: 'Presenta a alguien que quiere vender con ATHENEA+ y gana $ 10.000 por cada venta de telecomunicaciones, de hogar o de empresas, que haga.' };

const TITLE = 'Registra un referido';
const STEPS = [
  ['Déjanos los datos', 'Los tuyos y los de la persona que quiere vender. No necesitas cuenta.'],
  ['Recibe tu código', 'Con él sabemos que llegó por ti, y puedes preguntar cómo va.'],
  ['Nosotros la contactamos', 'Le escribimos por WhatsApp y la acompañamos para que empiece.'],
] as const;

/** Una sola escena, como la ficha de un producto: a un lado qué va a pasar y al otro la hoja para hacerlo. */
export default function ReferralPage() {
  return (
    <div className="tile-night scene bg-night text-mist">
      <Wrap className="grid items-start gap-x-16 gap-y-8 pt-8 pb-12 md:pt-14 md:pb-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="lg:sticky lg:top-28">
          <h1 className={`max-w-[12ch] ${headline(TITLE)}`}>{TITLE}</h1>
          <p className="mt-4 max-w-[34ch] text-lead text-pretty md:mt-5">Presenta a alguien que quiere vender con ATHENEA+ y gana con sus ventas de telecomunicaciones.</p>
          <div className="mt-7 md:mt-9">
            <p className="tnum font-display text-title text-white">{REFERRAL_BONUS}</p>
            <p className="mt-1.5 max-w-[34ch] text-pretty">por cada venta de hogar o de empresas que haga la persona que registras. No hay mínimo ni máximo: cada vez que vuelva a vender, vuelves a ganar.</p>
          </div>
          <ol aria-label="Cómo funciona" className="mt-12 max-lg:hidden">
            {STEPS.map(([title, text]) => (
              <li key={title} className="group relative flex gap-5 pb-9 last:pb-0">
                {/* El enlace entre dos nudos, con las dos caras de la figura de la red */}
                <span aria-hidden className="absolute top-8 -bottom-1 left-[13px] w-1.5 bg-[linear-gradient(90deg,#0a8fea_50%,#0766bd_50%)] group-last:hidden" />
                <Glyph piece="gem" className="relative size-8 shrink-0" />
                <div className="pt-0.5"><h2 className="font-display text-item text-white">{title}</h2><p className="mt-1.5 max-w-[38ch] text-pretty">{text}</p></div>
              </li>
            ))}
          </ol>
        </div>
        <div className="min-w-0 rounded-3xl bg-white p-5 text-text sm:p-8 lg:p-10"><ReferralForm /></div>
      </Wrap>
    </div>
  );
}
