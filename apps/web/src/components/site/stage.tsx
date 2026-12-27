import { IconChevronRight } from '@tabler/icons-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Wrap } from './parts';

/**
 * El escenario de una capacitación: a la izquierda qué es y el botón; a la derecha, la pieza en grande.
 * `wide` la pone a todo lo ancho, para ver el video.
 */
export function Stage({ trail, title, text, meta, action, wide = false, children }: { trail: { href: string; label: string }[]; title: string; text?: string | null; meta: ReactNode; action?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <div className="tile-night overflow-hidden bg-night text-white">
      <Wrap className="pt-5 md:pt-8">
        <nav aria-label="Ruta"><ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-mist">
          {trail.map((t, i) => <li key={t.href} className="flex items-center gap-1.5">{i ? <IconChevronRight size={14} aria-hidden /> : null}<Link href={t.href} className="hover:text-white hover:underline">{t.label}</Link></li>)}
        </ol></nav>
        <div className={`stage ${wide ? 'stage-wide' : ''}`}>
          <div className="stage-text">
            <h1 className={`font-display ${title.length > 48 ? 'max-w-[24ch] text-[clamp(1.75rem,1.4rem+1.4vw,2.625rem)]' : 'max-w-[16ch] text-[clamp(2.125rem,1.5rem+2.5vw,3.75rem)]'} leading-[1.03] font-medium tracking-[-0.03em] text-balance text-white`}>{title}</h1>
            {text ? <p className="mt-4 max-w-[44ch] text-lg leading-relaxed text-pretty text-mist md:mt-5">{text}</p> : null}
            <p className="tnum mt-4 text-mist">{meta}</p>
            {action ? <div className="mt-7">{action}</div> : null}
          </div>
          <div className="stage-object">{children}</div>
        </div>
      </Wrap>
    </div>
  );
}
