import type { PhotoMatch } from '@athenea/contracts';
import { normalize } from '../../platform/text.js';

/** "ATHEST00001 (2)", "ATHEST00001-2" o "ATHEST00001_2": la segunda foto de ese producto. */
const NTH = /(?:[\s_-]+\(?(\d{1,2})\)?|\((\d{1,2})\))$/;
/** Lo que dice el nombre de un archivo, de lo más exacto a lo menos: tal cual, sin su número al final, y solo su primera palabra ("ATHEST00001 frente.jpg"). */
export function readName(file: string): { text: string; at: number }[] {
  const stem = file.replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]{2,5}$/i, '').trim(), nth = NTH.exec(stem), first = /^\S+(?=\s)/.exec(stem)?.[0];
  const at = nth ? Number(nth[1] ?? nth[2]) : 0;
  return [{ text: stem, at: 0 }, ...(nth ? [{ text: stem.slice(0, nth.index).trim(), at }] : []), ...(first ? [{ text: first, at }] : [])].filter((t) => t.text);
}
/** Lo que hay que ir a buscar para saber de quién son esas fotos. */
export const wanted = (files: string[]) => { const texts = [...new Set(files.flatMap((f) => readName(f).map((t) => t.text)))]; return { skus: texts.map((t) => t.toUpperCase()), names: texts.map(normalize).filter(Boolean) }; };

/** De qué producto es cada foto: por su SKU o, si no, por su nombre completo. Un nombre que tienen dos productos no se adivina. */
export function matchPhotos(files: string[], products: { sku: string; name: string; /** Los de sus opciones. */ skus?: string[] }[]): PhotoMatch[] {
  const bySku = new Map([...products.flatMap((p) => (p.skus ?? []).map((sku) => [sku.toUpperCase(), p.sku] as const)), ...products.map((p) => [p.sku.toUpperCase(), p.sku] as const)]), byName = Map.groupBy(products, (p) => p.name);
  return files.map((file) => {
    const tries = readName(file);
    const own = tries.find((t) => bySku.has(t.text.toUpperCase()));
    if (own) return { sku: bySku.get(own.text.toUpperCase())!, at: own.at };
    for (const { text, at } of tries.slice(0, 2)) { const named = byName.get(normalize(text)); if (named?.length === 1) return { sku: named[0]!.sku, at }; }
    return null;
  });
}
