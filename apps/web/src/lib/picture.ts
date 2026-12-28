import { ownImage } from '@athenea/contracts/images';
import type { CSSProperties } from 'react';

interface Picture { sizes?: string; srcSet?: string; src: string; style?: CSSProperties; referrerPolicy?: 'no-referrer' }

/**
 * Lo que el navegador necesita para pedir el tamaño justo de una foto ya preparada; mientras llega se ve su color.
 * Una recién enlazada desde otro sitio va directa, hasta que la API termine de traerla.
 */
export function picture(url: string, sizes: string, upTo = Infinity): Picture {
  const own = ownImage(url);
  if (!own) return { src: url, referrerPolicy: 'no-referrer' };
  const widths = own.widths.filter((w, i) => i === 0 || w <= upTo);
  return { sizes, srcSet: widths.map((w) => `${own.at(w)} ${w}w`).join(', '), src: own.at(widths.at(-1)!), style: { backgroundColor: own.color } };
}

/** Los mismos tamaños en AVIF, que pesa cerca de un tercio menos. Solo de las fotos propias. */
export const avifSet = (url: string, upTo = Infinity) => { const own = ownImage(url); return own?.widths.filter((w, i) => i === 0 || w <= upTo).map((w) => `${own.at(w, 'avif')} ${w}w`).join(', '); };

/** Un solo tamaño, para una miniatura. */
export const small = (url: string, width = 160) => { const own = ownImage(url); return own ? own.at(own.widths.find((w) => w >= width) ?? own.widths.at(-1)!) : url; };
/** La que se ve al compartir el enlace. En JPG: WhatsApp no siempre muestra las WebP. */
export const shared = (url: string | null | undefined) => (url ? { openGraph: { images: [ownImage(url)?.share ?? url] } } : {});
