'use client';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ProductEditor } from '@/components/product-editor';
import { Button, Empty, Failed, LinkButton, SkeletonRows } from '@/components/ui';
import { api, query } from '@/lib/api';
import { plural } from '@/lib/format';
import type { Counted, PStatus, ProductRow } from '@/lib/types';

const BATCH = 100;
const START = { batch: 0, page: 1, published: 0, publishedInBatch: [] as string[], skipped: [] as string[] };

/** Revisión continua: se publica o se salta, y aparece el siguiente. */
export default function Review() {
  const category = useSearchParams().get('categoria');
  const [state, setState] = useState(START);
  const { batch, page, published, publishedInBatch, skipped } = state;
  const { data, error, refetch, isPending } = useQuery({
    queryKey: ['review', category, batch, page], staleTime: Infinity, gcTime: 0,
    queryFn: () => api<Counted<ProductRow, PStatus>>(`/admin/catalog/products${query({ status: 'DRAFT', category, pageSize: BATCH, page })}`),
  });
  const current = data?.items.find((p) => !skipped.includes(p.id) && !publishedInBatch.includes(p.id));
  const remaining = data ? Math.max(0, data.total - publishedInBatch.length - skipped.length) : 0;
  const needsMore = Boolean(data) && !current && remaining > 0;
  // Lo publicado sale de la lista y lo saltado se queda al principio: la tanda siguiente empieza tras lo saltado
  useEffect(() => {
    if (needsMore) setState((s) => ({ ...s, batch: s.batch + 1, page: Math.floor(s.skipped.length / BATCH) + 1, publishedInBatch: [] }));
  }, [needsMore]);
  if (error) return <Failed error={error} retry={() => void refetch()} />;
  if (isPending || needsMore) return <SkeletonRows />;
  if (!current) {
    return (
      <Empty title={skipped.length ? 'Llegaste al final' : 'No queda nada por revisar'} action={skipped.length
        ? <Button variant="primary" onClick={() => setState((s) => ({ ...START, batch: s.batch + 1, published: s.published }))}>Volver a los {skipped.length} que saltaste</Button>
        : <LinkButton href="/panel/productos">Ver productos</LinkButton>}>
        {published ? `Terminaste con ${plural(published, 'producto', 'productos')} en esta sesión.` : 'Los productos que se suban como borrador aparecerán aquí.'}
      </Empty>
    );
  }
  return (
    <ProductEditor key={current.id} id={current.id} review={{
      remaining,
      onPublished: () => { window.scrollTo({ top: 0 }); setState((s) => ({ ...s, published: s.published + 1, publishedInBatch: [...s.publishedInBatch, current.id] })); },
      onSkip: () => { window.scrollTo({ top: 0 }); setState((s) => ({ ...s, skipped: [...s.skipped, current.id] })); },
    }} />
  );
}
