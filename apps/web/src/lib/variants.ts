import { daysOf, monthly, optionLabel } from './product';

/** `raw` es el texto guardado ("30 DIAS"). Se edita como se lee ("30 días") y, si no se tocó, vuelve tal como estaba. */
export interface Variant { key: string; raw?: string; label: string; price: number | null; available: boolean }

export const newVariant = (label = '', price: number | null = null): Variant => ({ key: crypto.randomUUID(), label, price, available: true });
export const fromSaved = ({ id, label, price, available }: { id: string; label: string; price: number | null; available: boolean }): Variant => ({ key: id, raw: label, label: optionLabel(label), price, available });
export const toSaved = ({ raw, label, price, available }: Variant) => ({ label: raw !== undefined && label === optionLabel(raw) ? raw : label, price, available });

/** Un solo precio, sin nada que elegir: no hace falta mostrar el nombre de la opción. */
export const isSingle = (variants: Variant[]) => variants.length === 1 && /^(único|unico|única|unica|principal|estándar|estandar)$/i.test(variants[0]!.label.trim());
/** Como en la página: los nombres cortos van en casillas y los largos en renglones. */
export const inTiles = (variants: Variant[]) => variants.every((v) => v.label.length <= 18);

const TERMS = [30, 60, 90, 120, 180, 365];
/** Los plazos de siempre que este producto aún no tiene. */
export const missingTerms = (variants: Variant[]) => (isSingle(variants) || variants.every((v) => !v.label.trim() || daysOf(v.label)) ? TERMS.filter((days) => !variants.some((v) => { const had = daysOf(v.label); return had === days || (days === 365 && had === 360); })) : []);

/** Agrega un plazo en su lugar, de menor a mayor. El primero aprovecha el precio que ya había. */
export function addTerm(variants: Variant[], days: number): Variant[] {
  const label = `${days} días`;
  if (isSingle(variants)) return [{ ...variants[0]!, label }];
  const at = variants.findIndex((v) => (daysOf(v.label) ?? Infinity) > days);
  return at < 0 ? [...variants, newVariant(label)] : variants.toSpliced(at, 0, newVariant(label));
}

/** Lo que sale cada 30 días, y si sale más caro que comprar mes a mes: casi siempre es un cero de más. */
export function perMonth(variants: Variant[], variant: Variant): { each: number; dear: boolean } | null {
  const each = monthly(variant.price, variant.label);
  if (each === null) return null;
  const month = variants.find((v) => daysOf(v.label) === 30)?.price;
  return { each, dear: Boolean(month && each > month) };
}
