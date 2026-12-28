/** Aparte del resto y sin zod: lo usa el navegador, que no debe descargar las validaciones. */
const WIDTHS = [160, 320, 480, 640, 960, 1280, 1920];

/** Anchos en los que se guarda una imagen: nunca más grande que la original. */
export function imageWidths(width: number): number[] {
  const largest = Math.min(width, WIDTHS.at(-1)!);
  return [...WIDTHS.filter((w) => w < largest), largest];
}

export interface OwnImage { width: number; height: number; color: string; widths: number[]; at: (width: number, kind?: 'webp' | 'avif') => string; share: string; mini: string }

/** Lee lo que dice la dirección de una imagen ya preparada. null si es de otro sitio o aún no está lista. */
export function ownImage(url: string): OwnImage | null {
  const found = /^(.*\/img\/[0-9a-f]{16}-(\d{1,5})x(\d{1,5})-([0-9a-f]{6}))\/\d+\.webp$/.exec(url);
  if (!found) return null;
  const [, base, width, height, color] = found;
  return { width: Number(width), height: Number(height), color: `#${color}`, widths: imageWidths(Number(width)), at: (w, kind = 'webp') => `${base}/${w}.${kind}`, share: `${base}/compartir.jpg`, mini: `${base}/mini.webp` };
}
