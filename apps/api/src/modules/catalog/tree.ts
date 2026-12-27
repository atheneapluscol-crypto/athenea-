import type { CategoryNode } from '@athenea/contracts';

export interface FlatCategory {
  id: string; slug: string; name: string; description: string | null; imageUrl: string | null;
  parentId: string | null; position: number; isActive: boolean;
}

/** Árbol visible: una categoría inactiva oculta toda su rama. El conteo incluye las subcategorías. */
export function buildTree(categories: FlatCategory[], counts: ReadonlyMap<string, number>): CategoryNode[] {
  const byParent = Map.groupBy(categories.filter((c) => c.isActive), (c) => c.parentId);
  const build = (parentId: string | null): CategoryNode[] =>
    (byParent.get(parentId) ?? [])
      .toSorted((a, b) => a.position - b.position || a.name.localeCompare(b.name, 'es'))
      .map(({ id, slug, name, description, imageUrl }) => {
        const children = build(id);
        const productCount = children.reduce((sum, c) => sum + c.productCount, counts.get(id) ?? 0);
        return { id, slug, name, description, imageUrl, productCount, children };
      });
  return build(null);
}

export const collectIds = (nodes: CategoryNode[]): string[] => nodes.flatMap((n) => [n.id, ...collectIds(n.children)]);

export function findNode(nodes: CategoryNode[], slug: string): CategoryNode | undefined {
  for (const node of nodes) {
    const found = node.slug === slug ? node : findNode(node.children, slug);
    if (found) return found;
  }
  return undefined;
}

/** Mover una categoría dentro de su propia rama la dejaría huérfana. */
export function createsCycle(parents: ReadonlyMap<string, string | null>, id: string, parentId: string | null): boolean {
  const seen = new Set<string>();
  for (let at = parentId; at && !seen.has(at); at = parents.get(at) ?? null) {
    if (at === id) return true;
    seen.add(at);
  }
  return false;
}
