import { storeLabel } from '@athenea/contracts';
import { normalize } from '../../platform/text.js';
import type { BulkOption, BulkProduct } from '../catalog/index.js';

const MOST = 100;
/** Categorías que no dicen nada: si otra fila del mismo producto trae una de verdad, va esa. */
const VAGUE = /^(sin categoria|otros?)$/;

/** Lo que ya hay: de qué producto es cada SKU, y los de la Tienda, en su orden. */
export interface Stocked { owners: Record<string, string>; products: { sku: string; name: string; path: string[]; archived?: boolean }[] }

/**
 * Lo que se llama igual es un solo producto, y cada proveedor o bodega que lo tiene es una opción con su precio, de la más barata a la más cara.
 * Lo que ya está en el catálogo manda: cada fila vuelve al producto donde estaba, dos que se dejaron separados siguen separados,
 * y lo nuevo se suma al que ya se llama así, aunque el archivo sea la lista de un solo proveedor.
 */
export function groupStore(rows: BulkProduct[], { owners, products }: Stocked = { owners: {}, products: [] }): { products: BulkProduct[]; same: number } {
  const known = new Map(Object.entries(owners)), lines = rows.map((row, at) => ({ row, at, key: normalize(row.name) }));
  // El nombre de un producto lo cambia la fila de su propio SKU. Si a otra de sus opciones le cambiaron el suyo, ya no es de ese producto
  const stocked = new Map(products.map((p) => [p.sku, p])), claims = new Map(products.map((p) => [p.sku, normalize(p.name)])), first = new Map<string, string>();
  for (const { row, key } of lines) if (known.get(row.sku) === row.sku) claims.set(row.sku, key);
  // A uno archivado no se le suma nada nuevo: quedaría escondido
  for (const [id, key] of claims) if (!first.has(key) && !stocked.get(id)?.archived) first.set(key, id);
  type Line = (typeof lines)[number];
  const groups = new Map<string, Line[]>(), ofName = new Map<string, string[]>();
  const put = (id: string, line: Line) => { const group = groups.get(id); if (group) group.push(line); else { groups.set(id, [line]); ofName.set(line.key, [...(ofName.get(line.key) ?? []), id]); } };
  const fresh = lines.filter((line) => { const id = known.get(line.row.sku); if (!id || claims.get(id) !== line.key) return true; put(id, line); return false; });
  for (const line of fresh) put(ofName.get(line.key)?.find((id) => groups.get(id)!.length < MOST) ?? first.get(line.key) ?? line.row.sku, line);

  let same = 0;
  const merged = [...groups].map(([sku, found]) => {
    const all = found.toSorted((a, b) => a.at - b.at), head = all.find(({ row }) => row.sku === sku) ?? all[0]!, offers = new Map<string, BulkOption>();
    for (const { row } of all) {
      const offer = row.variants[0]!, key = JSON.stringify([normalize(offer.supplier ?? ''), normalize(offer.warehouse ?? ''), offer.price]), twin = offers.get(key);
      // La misma oferta escrita dos veces: es una sola, y se recuerda su otro SKU
      if (twin) { same++; twin.also = [...(twin.also ?? []), row.sku]; } else offers.set(key, { ...offer, ...(all.length > 1 ? { own: { name: row.name, categoryPath: row.categoryPath } } : {}) });
    }
    const variants = [...offers.values()].toSorted((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || 0);
    // Sin la fila de su SKU, al que ya estaba no se le cambian ni el nombre ni la categoría
    const kept = head.row.sku === sku ? undefined : stocked.get(sku);
    return { at: all[0]!.at, product: {
      ...head.row, sku, name: kept?.name ?? head.row.name, variants: variants.map((v, i) => ({ ...v, label: storeLabel(i, variants.length) })),
      categoryPath: kept?.path ?? ([head, ...all].find(({ row }) => !VAGUE.test(normalize(row.categoryPath.at(-1) ?? ''))) ?? head).row.categoryPath,
      description: all.find(({ row }) => row.description)?.row.description ?? null, imageUrls: all.find(({ row }) => row.imageUrls.length)?.row.imageUrls ?? [],
    } };
  });
  return { products: merged.toSorted((a, b) => a.at - b.at).map((m) => m.product), same };
}
