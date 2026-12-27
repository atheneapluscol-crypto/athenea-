'use client';
import type { Page } from '@athenea/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Empty, Failed, Frame, PageHeader, Pagination, SkeletonRows } from '@/components/ui';
import { api, query } from '@/lib/api';
import { ago, dateTime, describeAudit } from '@/lib/format';
import { useUrlState } from '@/lib/hooks';
import type { AuditEntry } from '@/lib/types';

export default function Activity() {
  const [params, set] = useUrlState();
  const page = Number(params.get('page')) || 1;
  const { data, error, isPending, refetch } = useQuery({ queryKey: ['audit', page], queryFn: () => api<Page<AuditEntry>>(`/admin/audit${query({ page, pageSize: 30 })}`), staleTime: 0, placeholderData: keepPreviousData });
  return (
    <>
      <PageHeader title="Actividad" description="Quién cambió qué en el panel, y cuándo." />
      <Frame>
        {error ? <Failed error={error} retry={() => void refetch()} /> : isPending ? <SkeletonRows /> : data.items.length ? <ul className="divide-y divide-line">{data.items.map((a) => <li key={a.id} className="flex items-baseline justify-between gap-4 px-4 py-2.5"><span><span className="font-medium text-ink">{a.actorName}</span> <span className="text-muted">·</span> {describeAudit(a.method, a.path)}</span><time dateTime={a.createdAt} title={dateTime(a.createdAt)} className="text-xs whitespace-nowrap text-muted">{ago(a.createdAt)}</time></li>)}</ul> : <Empty title="Sin actividad todavía">Cada cambio que se guarde en el panel quedará anotado aquí.</Empty>}
        {data ? <Pagination page={page} pageSize={30} total={data.total} onPage={(p) => set({ page: p })} /> : null}
      </Frame>
    </>
  );
}
