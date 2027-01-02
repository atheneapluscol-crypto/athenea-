'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { MEMBER, useMember } from '@/lib/progress';
import { Already } from './already';
import { Glyph } from './glyphs';
import { Arrow, siteButton, Wrap } from './parts';

/** Lo que se abre al registrarse. `wait` es lo que se ve mientras el navegador dice si ya lo hizo. */
export function Members({ children, otherwise, wait = <div className="min-h-[60svh]" /> }: { children: ReactNode; otherwise: ReactNode; wait?: ReactNode }) {
  const member = useMember();
  return member === null ? wait : member ? children : otherwise;
}

/** Va antes que el contenido y corre apenas se lee: marca la página de quien ya hace parte antes de pintarla. Así lo que es solo para unos (`.members`, `.undecided`) sale bien desde el primer instante, sin aparecer tarde ni empujar lo demás. */
export const MemberMark = () => <script dangerouslySetInnerHTML={{ __html: `try{if(localStorage.getItem('${MEMBER}')!==null)document.documentElement.dataset.member=''}catch{}` }} />;

/** En el lugar de una capacitación, para quien todavía no hace parte. */
export const JoinGate = ({ heading: Heading = 'h2' }: { heading?: 'h1' | 'h2' }) => (
  // Ocupa lo mismo que lo que se vio mientras tanto (`wait`): si fuera menos, el pie saltaría en una pantalla alta
  <Wrap className="min-h-[60svh] py-8 md:py-12">
    <section aria-labelledby="registrate" className="tile-night relative isolate overflow-hidden rounded-3xl bg-night p-7 text-mist md:p-14">
      <Heading id="registrate" className="max-w-[18ch] font-display text-part text-balance text-white">Se abren cuando te unes a ATHENEA+</Heading>
      <p className="mt-4 max-w-[44ch] text-lead text-pretty">Mira la capacitación inicial y regístrate. Es corta, es gratis y te deja abiertos todos los videos y las guías.</p>
      <div className="mt-8 flex flex-wrap items-start gap-x-6 gap-y-3">
        <Link href="/unirme" className={siteButton('cyan', 'group')}>Unirme<Arrow /></Link>
        <Already dark />
      </div>
      <Glyph piece="network" className="pointer-events-none absolute top-1/2 right-6 -z-1 w-40 -translate-y-1/2 max-md:hidden md:w-52 lg:right-14 lg:w-64" />
    </section>
  </Wrap>
);
