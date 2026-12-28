'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { useMember } from '@/lib/progress';
import { Glyph } from './glyphs';
import { Arrow, siteButton, Wrap } from './parts';

/** Lo que se abre al registrarse. `wait` es lo que se ve mientras el navegador dice si ya lo hizo. */
export function Members({ children, otherwise, wait = <div className="min-h-[60svh]" /> }: { children: ReactNode; otherwise: ReactNode; wait?: ReactNode }) {
  const member = useMember();
  return member === null ? wait : member ? children : otherwise;
}

/** En el lugar de una capacitación, para quien todavía no hace parte. */
export const JoinGate = ({ heading: Heading = 'h2' }: { heading?: 'h1' | 'h2' }) => (
  <Wrap className="py-8 md:py-12">
    <section aria-labelledby="registrate" className="tile-night relative isolate overflow-hidden rounded-3xl bg-night p-7 text-mist md:p-14">
      <Heading id="registrate" className="max-w-[18ch] font-display text-part text-balance text-white">Se abren cuando te unes a ATHENEA+</Heading>
      <p className="mt-4 max-w-[44ch] text-lead text-pretty">Mira la capacitación inicial y regístrate. Es corta, es gratis y te deja abiertos todos los videos y las guías.</p>
      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link href="/unirme" className={siteButton('cyan', 'group')}>Unirme<Arrow /></Link>
        <Link href="/unirme#datos" className="inline-flex min-h-11 items-center font-medium text-white underline underline-offset-4 hover:text-cyan">Ya me registré en otro equipo</Link>
      </div>
      <Glyph piece="network" className="pointer-events-none absolute -right-7 -bottom-7 -z-1 w-32 max-sm:hidden md:-bottom-8 md:w-72" />
    </section>
  </Wrap>
);
