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
