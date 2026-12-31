'use client';
import type { ImportItem, ImportItems, ImportShow } from '@athenea/contracts';
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useCallback } from 'react';
import { toast } from 'sonner';
import { api, query } from './api';

export interface ItemFilters { q: string; section: string; warehouse: string; supplier: string; show: ImportShow | '' }
type Pages = InfiniteData<ImportItems, number>;
type Change = { imageUrls?: string[]; skipped?: boolean };

/** Los productos de una carga que se está revisando, y lo que se decide sobre cada uno. */
export function useImportItems(job: string, filters: ItemFilters) {
  const client = useQueryClient();
  const list = useInfiniteQuery({
    queryKey: ['import-items', job, filters], initialPageParam: 0, placeholderData: keepPreviousData,
    queryFn: ({ pageParam }) => api<ImportItems>(`/admin/imports/${job}/products${query({ ...filters, after: pageParam })}`), getNextPageParam: (last) => last.next ?? undefined,
  });
  // Los totales van aparte: cambian con cada decisión, y la lista que se está mirando no tiene por qué volver a pedirse
  const facts = useQuery({ queryKey: ['import-facts', job], queryFn: () => api<ImportItems>(`/admin/imports/${job}/products?pageSize=1`), placeholderData: keepPreviousData });
  const refresh = useCallback(() => Promise.all(['import-items', 'import-facts'].map((key) => client.invalidateQueries({ queryKey: [key, job] }))), [client, job]);
  const change = useCallback(async (sku: string, did: Change) => {
    const put = (to: Change) => client.setQueriesData<Pages>({ queryKey: ['import-items', job] }, (old) => old && { ...old, pages: old.pages.map((p) => ({ ...p, items: p.items.map((i) => (i.sku === sku ? { ...i, ...to } : i)) })) });
    const was = client.getQueriesData<Pages>({ queryKey: ['import-items', job] }).flatMap(([, d]) => d?.pages ?? []).flatMap((p) => p.items).find((i) => i.sku === sku);
    put(did);
    try { await api(`/admin/imports/${job}/products`, { method: 'PUT', body: { items: [{ sku, ...did }] } }); await client.invalidateQueries({ queryKey: ['import-facts', job] }); }
    catch (error) { if (was) put({ imageUrls: was.imageUrls, skipped: was.skipped }); toast.error((error as Error).message); }
  }, [client, job]);
  /** Al separar o juntar cambian los productos que hay: la lista se vuelve a pedir. */
  const split = useCallback(async (sku: string, apart: boolean) => {
    try { await api(`/admin/imports/${job}/products`, { method: 'PUT', body: { items: [{ sku, split: apart }] } }); await refresh(); return true; } catch (error) { toast.error((error as Error).message); return false; }
  }, [job, refresh]);
  /** Deja por fuera, o vuelve a incluir, todo lo que cumple los filtros, no solo lo que ya se cargó en la pantalla. */
  const skipAll = useCallback(async (skipped: boolean) => {
    const skus: string[] = [];
    for (let after: number | null = 0; after !== null;) { const page: ImportItems = await api<ImportItems>(`/admin/imports/${job}/products${query({ ...filters, after, pageSize: 100 })}`); skus.push(...page.items.map((i) => i.sku)); after = page.next; }
    for (let i = 0; i < skus.length; i += 500) await api(`/admin/imports/${job}/products`, { method: 'PUT', body: { items: skus.slice(i, i + 500).map((sku) => ({ sku, skipped })) } });
    await refresh();
    return skus.length;
  }, [job, filters, refresh]);
  const items: ImportItem[] = (list.data?.pages ?? []).flatMap((p) => p.items).filter((i) => i.skipped === (filters.show === 'skipped'));
  return { ...list, items, facts: facts.data, refresh, change, split, skipAll };
}
