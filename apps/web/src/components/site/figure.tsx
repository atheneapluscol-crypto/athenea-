import type { CSSProperties } from 'react';
import { PARTS, type Piece } from '../../../figures/figures';
import { figureUrl, Glyph } from './glyphs';

/**
 * Una figura que se mueve por partes al acercarse a su casilla (`tile` o `door`): cada parte toma su lugar y se enciende en
 * su turno. Los trazos de todas están en un solo archivo; aquí solo va el movimiento. Se usa en páginas del servidor, no en el navegador.
 */
export function Figure({ piece, className = '' }: { piece: Piece; className?: string }) {
  const parts = PARTS[piece];
  if (!parts) return <Glyph piece={piece} className={className} />;
  const at = (id: string) => `${figureUrl('partes')}#${piece}-${id}`;
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" className={`overflow-visible ${className}`}>
      {parts.map(({ id, to: [x, y, turn = 0, grow = 1], step, faces, lit }) => (
        <g key={id} className="part" style={{ '--to': `translate(${x}px,${y}px) rotate(${turn}deg) scale(${grow})`, '--step': step } as CSSProperties}>
          {faces ? <use href={at(id)} /> : null}{lit ? <use href={at(`${id}-lit`)} className="part-lit" /> : null}
        </g>
      ))}
    </svg>
  );
}
