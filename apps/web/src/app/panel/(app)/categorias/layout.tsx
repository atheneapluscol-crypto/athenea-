'use client';
import { useSelectedLayoutSegment } from 'next/navigation';
import type { ReactNode } from 'react';
import { CategoryTree } from '@/components/category-tree';

/** Con una categoría abierta, el árbol queda al lado. */
export default function CategoriesLayout({ children }: { children: ReactNode }) {
  const segment = useSelectedLayoutSegment();
  if (!segment) return children;
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-10 xl:grid-cols-[17rem_minmax(0,1fr)]"><CategoryTree current={segment} />{children}</div>;
}
