'use client';
import { keepPreviousData, useInfiniteQuery, type InfiniteData } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useMemo } from 'react';
import { api, query } from './api';
import type { Counted, PStatus, ProductRow } from './types';

const PAGE_SIZE = 60;
type ListPage = Counted<ProductRow, PStatus>;

const collect = ({ pages }: InfiniteData<ListPage>) => {
  // Si algo cambió entre una página y otra, un producto puede venir repetido
  const items = [...new Map(pages.flatMap((p) => p.items).map((p) => [p.id, p])).values()];
  const last = pages.at(-1)!;
  return { items, total: last.total, counts: last.counts };
};

/** La lista con los filtros de la dirección. El catálogo y la columna de la ficha leen la misma. */
export function useProductList() {
  const params = useSearchParams();
  const get = (key: string) => params.get(key) ?? '';
  const filters = { status: get('estado'), q: get('q'), category: get('categoria'), issue: get('falta'), sort: get('orden') };
  const list = useInfiniteQuery({
    queryKey: ['products', filters], initialPageParam: 1, placeholderData: keepPreviousData, select: collect,
    queryFn: ({ pageParam }) => api<ListPage>(`/admin/catalog/products${query({ ...filters, page: pageParam, pageSize: PAGE_SIZE })}`),
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  });
  return { ...list, filters, items: list.data?.items ?? [], total: list.data?.total ?? 0, counts: list.data?.counts };
}

/** Los filtros viajan con cada enlace: al volver o recargar, la lista es la misma. */
export function useProductHref() {
  const search = useSearchParams().toString();
  return useMemo(() => (id = '') => `/panel/productos${id && `/${id}`}${search && `?${search}`}`, [search]);
}

/** Los vecinos de un producto. En una cola (por revisar, sin foto, sin precio) después del último se vuelve al primero. */
export function neighbours<T extends { id: string }>(items: T[], id: string, loop: boolean) {
  const at = items.findIndex((p) => p.id === id);
  const other = loop ? items.find((p) => p.id !== id) : undefined;
  return { at, prev: at > 0 ? items[at - 1] : undefined, next: at < 0 ? other : items[at + 1] ?? other };
}
