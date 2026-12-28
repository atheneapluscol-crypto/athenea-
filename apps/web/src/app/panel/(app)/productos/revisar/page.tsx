'use client';
import { useQuery } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { Failed, SkeletonRows } from '@/components/ui';
import { api, query } from '@/lib/api';
import { useMe } from '@/lib/taste';
import { useTaken } from '@/lib/together';
import type { Counted, PStatus, ProductRow } from '@/lib/types';

/** Entrada a la revisión: abre el primero que nadie ha revisado ni tiene abierto, con la cola al lado. */
export default function Review() {
  const router = useRouter();
  const categoria = useSearchParams().get('categoria');
  const { data, error, refetch } = useQuery({
    queryKey: ['products', 'first', categoria], staleTime: 0, gcTime: 0,
    queryFn: () => api<Counted<ProductRow, PStatus>>(`/admin/catalog/products${query({ issue: 'no_review', category: categoria, pageSize: 20 })}`),
  });
  const taken = useTaken(useMe().data?.id), first = data?.items.find((p) => !taken.has(p.id)) ?? data?.items[0];
  useEffect(() => { if (data) router.replace(`/panel/productos${first ? `/${first.id}` : ''}${query({ falta: 'no_review', categoria })}`); }, [data, first, categoria, router]);
  return error ? <Failed error={error} retry={() => void refetch()} /> : <SkeletonRows />;
}
