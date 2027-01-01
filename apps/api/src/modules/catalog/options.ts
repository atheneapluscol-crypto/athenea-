import { storeLabel } from '@athenea/contracts';

/** Una opción como viene en un archivo. `also`: otros SKU de la misma oferta. `own`: cómo se llamaba su fila, por si se separa. */
export interface BulkOption { label: string; price: number | null; sku?: string | null; supplier?: string | null; warehouse?: string | null; also?: string[]; stock?: number; own?: { name: string; categoryPath: string[]; key?: string; search?: string } }
export interface SavedOption { label: string; price: number | null; available: boolean; sku: string | null; supplier: string | null; warehouse: string | null }

/** Las que puso la carga se numeran solas; a las que alguien les escribió un nombre no se les toca. */
const NUMBERED = /^(Único|Opción \d+)$/;

export const numbered = <T extends { label: string }>(all: T[]) => all.map((o, i) => (NUMBERED.test(o.label) ? { ...o, label: storeLabel(i, all.length) } : o));

/**
 * Cómo quedan las opciones de un producto cuando el archivo no trae columna de variantes: cada fila es la oferta de un SKU.
 * Las que ya estaban conservan su lugar, para que la "Opción 1" de hoy sea la de ayer; las nuevas van después. Lo que el archivo no menciona se queda:
 * puede ser la lista de un solo proveedor. `mentioned`: todos los SKU del archivo, porque el que cambió de producto deja este.
 */
export function mergeOptions(product: string, before: SavedOption[], offers: BulkOption[], mentioned: Set<string>): SavedOption[] {
  const skuOf = (o: { sku?: string | null }) => o.sku ?? product, bySku = new Map(offers.map((o) => [skuOf(o), o])), had = new Set(before.map(skuOf));
  const kept = before.flatMap((o): SavedOption[] => {
    const now = bySku.get(skuOf(o));
    if (now) return [{ ...o, price: now.price, supplier: now.supplier ?? o.supplier, warehouse: now.warehouse ?? o.warehouse }];
    return mentioned.has(skuOf(o)) ? [] : [o];
  });
  const added = offers.filter((o) => !had.has(skuOf(o))).map((o) => ({ label: o.label, price: o.price, available: true, sku: skuOf(o) === product ? null : skuOf(o), supplier: o.supplier ?? null, warehouse: o.warehouse ?? null }));
  return numbered([...kept, ...added]);
}
