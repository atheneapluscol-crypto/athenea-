'use client';
import { useQuery } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { Failed, SkeletonRows } from '@/components/ui';
import { api, query } from '@/lib/api';
import type { Counted, PStatus, ProductRow } from '@/lib/types';

/** Entrada a la revisión: abre el primero que está por revisar, con la cola al lado. */
export default function Review() {
  const router = useRouter();
  const categoria = useSearchParams().get('categoria');
  const { data, error, refetch } = useQuery({
    queryKey: ['products', 'first', categoria], staleTime: 0, gcTime: 0,
    queryFn: () => api<Counted<ProductRow, PStatus>>(`/admin/catalog/products${query({ status: 'DRAFT', category: categoria, pageSize: 1 })}`),
  });
  useEffect(() => { if (data) router.replace(`/panel/productos${data.items[0] ? `/${data.items[0].id}` : ''}${query({ estado: 'DRAFT', categoria })}`); }, [data, categoria, router]);
  return error ? <Failed error={error} retry={() => void refetch()} /> : <SkeletonRows />;
}
