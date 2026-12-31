import { count } from './format';
import { optionLabel } from './product';
import { toSaved, type Variant } from './variants';

/** Lo que dos personas pueden cambiar de un producto a la vez. */
export interface Sheet { name: string; description: string; categoryId: string; optionName: string; formUrl: string; sku: string; status: string; position: number; imageUrls: string[]; variants: Variant[] }
/** Los dos cambiaron lo mismo, y distinto: lo decide quien está editando. */
export interface Clash { key: string; label: string; mine: string; theirs: string; /** El producto con lo del otro en ese punto. */ take: <T extends Sheet>(form: T) => T }

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const FIELDS = { name: 'Nombre', categoryId: 'Categoría', description: 'Descripción', optionName: 'Qué cambia entre las opciones', formUrl: 'Formulario', sku: 'Código (SKU)', status: 'Estado', position: 'Orden', imageUrls: 'Fotos' } as const;
type Plain = keyof typeof FIELDS;
const PARTS = { label: 'Nombre', price: 'Precio', available: 'Disponible', sku: 'SKU', supplier: 'Proveedor', warehouse: 'Bodega' } as const;
const say = { price: (v: Variant) => (v.price === null ? 'Consultar' : `$ ${count(v.price)}`), label: (v: Variant) => v.label, available: (v: Variant) => (v.available ? 'Disponible' : 'Agotado'), sku: (v: Variant) => v.sku || 'El del producto', supplier: (v: Variant) => v.supplier || 'Vacío', warehouse: (v: Variant) => v.warehouse || 'Vacía' };

/**
 * `base` es de donde partió quien edita, `mine` lo que lleva y `theirs` lo que otro acaba de guardar.
 * Lo que solo cambió uno se queda con ese cambio. Lo que cambiaron los dos se deja como lo lleva quien edita, y se pregunta.
 */
export function merge<T extends Sheet>(base: T, mine: T, theirs: T, show: (field: Plain, form: T) => string = (field, form) => String(form[field])): { form: T; clashes: Clash[] } {
  const form = { ...mine }, clashes: Clash[] = [];
  for (const field of Object.keys(FIELDS) as Plain[]) {
    if (same(theirs[field], base[field]) || same(theirs[field], mine[field])) continue;
    if (same(mine[field], base[field])) Object.assign(form, { [field]: theirs[field] });
    else clashes.push({ key: field, label: FIELDS[field], mine: show(field, mine), theirs: show(field, theirs), take: (f) => ({ ...f, [field]: theirs[field] }) });
  }
  const variants = mergeVariants(base.variants, mine.variants, theirs.variants);
  form.variants = variants.list;
  return { form, clashes: [...clashes, ...variants.clashes] };
}

function mergeVariants(base: Variant[], mine: Variant[], theirs: Variant[]): { list: Variant[]; clashes: Clash[] } {
  const clashes: Clash[] = [], was = new Map(base.map((v) => [v.key, v])), now = new Map(theirs.map((v) => [v.key, v])), used = new Set<string>();
  const list = mine.flatMap((m): Variant[] => {
    const b = was.get(m.key);
    // Los dos agregaron "60 días" por su cuenta: es la misma opción
    const t = now.get(m.key) ?? (b ? undefined : theirs.find((x) => !was.has(x.key) && !used.has(x.key) && optionLabel(x.label).toLowerCase() === optionLabel(m.label).trim().toLowerCase()));
    // La quitó el otro: se va, a menos que quien edita la haya tocado
    if (!t) return b && same(toSaved(m), toSaved(b)) ? [] : [m];
    used.add(t.key);
    // Emparejadas por el nombre, el nombre ya es el mismo aunque lo hayan escrito distinto
    const out: Variant = { ...m, key: t.key, raw: t.raw, label: b ? m.label : t.label };
    if (b && same(toSaved(m), toSaved(b))) return [t];
    for (const part of Object.keys(PARTS) as (keyof typeof PARTS)[]) {
      if (t[part] === out[part] || (b && t[part] === b[part])) continue;
      if (b && m[part] === b[part]) Object.assign(out, { [part]: t[part] });
      else clashes.push({ key: `${t.key}.${part}`, label: `${PARTS[part]} de ${t.label.trim() || 'una opción'}`, mine: say[part](m), theirs: say[part](t), take: (f) => ({ ...f, variants: f.variants.map((v) => (v.key === t.key ? { ...v, [part]: t[part] } : v)) }) });
    }
    return [out];
  });
  // Lo que agregó el otro entra detrás de lo que tenía antes. Lo que quitó quien edita, quitado se queda
  theirs.forEach((t, i) => {
    if (used.has(t.key) || was.has(t.key)) return;
    const before = theirs.slice(0, i).findLast((x) => list.some((v) => v.key === x.key));
    list.splice(before ? list.findIndex((v) => v.key === before.key) + 1 : 0, 0, t);
  });
  return { list, clashes };
}

/** Lo escrito mientras se guardaba, puesto sobre lo guardado: allá cada opción de precio recibe un nombre interno nuevo. */
export function rebase<T extends Sheet>(sent: T, written: T, stored: T): T {
  const named = new Map(sent.variants.map((v, i) => [v.key, stored.variants[i]?.key ?? v.key]));
  const as = (form: T): T => ({ ...form, variants: form.variants.map((v) => ({ ...v, key: named.get(v.key) ?? v.key })) });
  return merge(as(sent), as(written), stored).form;
}
