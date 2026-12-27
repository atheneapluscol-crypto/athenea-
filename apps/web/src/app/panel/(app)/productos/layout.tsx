'use client';
import { useSelectedLayoutSegment } from 'next/navigation';
import type { ReactNode } from 'react';
import { ProductQueue } from '@/components/product-queue';

/** Con un producto abierto, la lista queda al lado y conserva su sitio al pasar de uno a otro. */
export default function ProductsLayout({ children }: { children: ReactNode }) {
  const segment = useSelectedLayoutSegment();
  if (!segment || segment === 'revisar') return children;
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-10 xl:grid-cols-[17rem_minmax(0,1fr)]"><ProductQueue current={segment} />{children}</div>;
}
