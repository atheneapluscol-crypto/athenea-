import localFont from 'next/font/local';
import type { Viewport } from 'next';
import type { ReactNode } from 'react';
import { EntryArt } from '@/components/entry-art';

const grotesk = localFont({ src: '../../../fonts/space-grotesk-latin.woff2', weight: '300 700', variable: '--font-grotesk' });

export const viewport: Viewport = { themeColor: '#020916' };

/** La misma hoja del panel, partida: a la izquierda el emblema de noche, a la derecha el formulario. Siempre oscura (`noche`, en globals.css), aunque el panel tenga otro tema. */
export default function AccessLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${grotesk.variable} noche min-h-dvh lg:p-2.5`}>
      <div className="grid min-h-dvh bg-sheet max-lg:grid-rows-[auto_1fr] lg:min-h-[calc(100dvh-1.25rem)] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:rounded-2xl lg:border lg:border-line lg:p-2 lg:shadow-sheet">
        <aside className="entry relative isolate overflow-hidden text-white max-lg:h-[max(13rem,30svh)] lg:rounded-xl">
          <EntryArt className="absolute inset-0 -z-10 size-full" />
          <p className="p-5 text-lg font-semibold tracking-[-0.01em] lg:p-8">ATHENEA<span className="text-cyan">+</span></p>
          <p className="absolute bottom-0 left-0 max-w-[20ch] p-8 font-display text-part text-balance max-lg:hidden">Todo ATHENEA+ se sostiene desde aquí</p>
        </aside>
        <main className="grid px-5 py-9 sm:place-items-center lg:py-10"><div className="w-full max-w-[22rem] max-sm:mx-auto">{children}</div></main>
      </div>
    </div>
  );
}
