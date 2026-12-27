import type { ReactNode } from 'react';
import { headline, Trail, Wrap } from './parts';

/**
 * El escenario de una capacitación: a la izquierda qué es y el botón; a la derecha, la pieza en grande.
 * `wide` la pone a todo lo ancho, para ver el video.
 */
export function Stage({ trail, title, text, meta, action, wide = false, children }: { trail: { href: string; label: string }[]; title: string; text?: string | null; meta: ReactNode; action?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <div className="tile-night overflow-hidden bg-night text-white">
      <Wrap className="pt-5 md:pt-8">
        <Trail items={trail} />
        <div className={`stage ${wide ? 'stage-wide' : ''}`}>
          <div className="stage-text">
            <h1 className={`${title.length > 48 ? 'max-w-[24ch]' : 'max-w-[16ch]'} ${headline(title)}`}>{title}</h1>
            {text ? <p className="mt-4 max-w-[40ch] text-lead text-pretty text-mist md:mt-5">{text}</p> : null}
            <p className="tnum mt-4 text-mist">{meta}</p>
            {action ? <div className="mt-7">{action}</div> : null}
          </div>
          <div className="stage-object">{children}</div>
        </div>
      </Wrap>
    </div>
  );
}
