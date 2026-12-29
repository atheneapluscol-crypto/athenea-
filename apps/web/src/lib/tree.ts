import type { Category } from './types';

export interface TreeItem { category: Category; depth: number; path: string; total: number }

/** Recorre el árbol en orden; `total` suma los productos de las subcategorías. */
export function flatten(categories: Category[]): TreeItem[] {
  const byParent = Map.groupBy(categories, (c) => c.parentId);
  const walk = (parentId: string | null, depth: number, prefix: string): TreeItem[] =>
    (byParent.get(parentId) ?? []).flatMap((category) => {
      const path = prefix ? `${prefix} › ${category.name}` : category.name;
      const below = walk(category.id, depth + 1, path);
      const total = category._count.products + below.filter((b) => b.depth === depth + 1).reduce((sum, b) => sum + b.total, 0);
      return [{ category, depth, path, total }, ...below];
    });
  return walk(null, 0, '');
}
export function descendants(categories: Category[], id: string): Set<string> {
  const found = new Set([id]);
  for (let size = 0; size !== found.size;) { size = found.size; for (const c of categories) if (c.parentId && found.has(c.parentId)) found.add(c.id); }
  return found;
}

/** `above`: está visible, pero alguna de las que la contienen está oculta. `empty`: no tiene nada publicado. `opening`: tampoco, pero es una línea que ya
 * tiene secciones; la página la presenta con ellas y sin abrir. */
export type OnPage = 'shown' | 'hidden' | 'above' | 'empty' | 'opening';
/** Las mismas cuentas que hace la página: solo se ve lo activo, dentro de algo activo y con productos publicados. */
export function onPage(categories: Category[]): Map<string, { state: OnPage; published: number }> {
  const byParent = Map.groupBy(categories, (c) => c.parentId);
  const found = new Map<string, { state: OnPage; published: number }>();
  const walk = (c: Category, above: boolean): number => {
    const covered = above || !c.isActive;
    const published = (byParent.get(c.id) ?? []).reduce((sum, child) => { const inside = walk(child, covered); return child.isActive ? sum + inside : sum; }, c.published);
    found.set(c.id, { published, state: !c.isActive ? 'hidden' : above ? 'above' : published ? 'shown' : 'empty' });
    return published;
  };
  for (const root of byParent.get(null) ?? []) {
    if (walk(root, false) || !root.isActive) continue;
    const inside = (byParent.get(root.id) ?? []).filter((c) => c.isActive);
    if (inside.length) for (const c of [root, ...inside]) found.set(c.id, { published: 0, state: 'opening' });
  }
  return found;
}

/** Los hermanos en orden, con `id` puesto antes de `before` (o al final). */
export function placeAt(categories: Category[], parentId: string | null, id: string, before: string | null): string[] {
  const ids = categories.filter((c) => c.parentId === parentId && c.id !== id).map((c) => c.id);
  const at = before === null ? -1 : ids.indexOf(before);
  return ids.toSpliced(at < 0 ? ids.length : at, 0, id);
}
/** Lo que quedará guardado, para mostrarlo sin esperar la respuesta. */
export function applyOrder(categories: Category[], parentId: string | null, ids: string[]): Category[] {
  const at = new Map(ids.map((id, position) => [id, position]));
  return categories.map((c) => (at.has(c.id) ? { ...c, parentId, position: at.get(c.id)! } : c)).toSorted((a, b) => a.position - b.position);
}
