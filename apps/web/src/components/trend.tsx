'use client';
import type { Trend } from '@athenea/contracts';
import { IconArrowDownRight, IconArrowUpRight } from '@tabler/icons-react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, query } from '@/lib/api';
import { sentenceCase } from '@/lib/copy';
import { count } from '@/lib/format';
import { useTaste } from '@/lib/taste';
import { best, columnName, compare, RANGES, type By } from '@/lib/trend';
import { Ranking } from './ranking';
import { TrendChart } from './trend-chart';
import { Failed, Frame, Skeleton, Tabs, cx } from './ui';

const BEST: Record<By, string> = { DAY: 'El mejor día fue el', WEEK: 'La mejor fue la', MONTH: 'El mejor mes fue' };

/** Cómo va el negocio, visto desde la página: cuántas consultas llegan y qué las mueve. */
export function Business() {
  const [by, setBy] = useState<By>(useTaste().chart);
  const [view, setView] = useState('lines');
  const { data, error, isPlaceholderData, refetch } = useQuery({ queryKey: ['orders', 'trend', by], queryFn: () => api<Trend>(`/admin/orders/trend${query({ by })}`), placeholderData: keepPreviousData, refetchInterval: 60_000 });
  // Mientras llega lo nuevo se sigue viendo lo anterior, con sus propias fechas
  const drawn = data?.by ?? by;
  const change = data && compare(data, drawn), top = data && best(data.points);
  const items = view === 'lines' ? data?.lines.map((l) => ({ ...l, name: l.name ? sentenceCase(l.name) : 'Productos eliminados' })) : data?.products;
  return (
    <section aria-labelledby="negocio" className="col-span-full">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="negocio" className="text-base">Cómo va el negocio</h2>
        <div role="group" aria-label="Fechas" className="flex rounded-lg border border-line bg-wash p-0.5">
          {(Object.keys(RANGES) as By[]).map((key) => <button key={key} type="button" aria-pressed={by === key} onClick={() => setBy(key)} className="h-8 rounded-md px-3 font-medium text-muted transition-colors duration-150 hover:text-ink aria-pressed:bg-sheet aria-pressed:text-ink aria-pressed:shadow-button pointer-coarse:h-10">{RANGES[key].label}</button>)}
        </div>
      </div>
      {error && !data ? <Frame><Failed error={error} retry={() => void refetch()} /></Frame> : (
        <div className={cx('grid grid-cols-[minmax(0,1fr)] gap-5 transition-opacity duration-150 xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]', isPlaceholderData && 'opacity-60')}>
          <Frame className="overflow-visible p-4 sm:p-5">
            {data ? (
              <>
                <p className="text-muted">Consultas desde la página</p>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <p className="tnum text-2xl font-semibold tracking-[-0.02em] text-ink">{count(data.total)}</p>
                  {change ? <p className={cx('tnum flex items-center gap-1', change.up === null ? 'text-muted' : change.up ? 'text-ok' : 'text-bad')}>{change.up === null ? null : change.up ? <IconArrowUpRight size={16} aria-hidden /> : <IconArrowDownRight size={16} aria-hidden />}{change.text}</p> : null}
                </div>
                <div className="mt-4"><TrendChart points={data.points} by={drawn} /></div>
                <p className="mt-1 text-xs text-muted">{top ? `${BEST[drawn]} ${columnName(drawn, top.from)}, con ${count(top.count)}.` : 'Aún no hay consultas en estas fechas.'}</p>
              </>
            ) : <div className="space-y-4"><Skeleton className="h-10 w-40" /><Skeleton className="h-60" /></div>}
          </Frame>
          <Frame>
            <Tabs value={view} onChange={setView} items={[{ value: 'lines', label: 'Por línea' }, { value: 'products', label: 'Por producto' }]} />
            <div className="p-4 sm:px-5">
              {items?.length ? <Ranking items={items} href={view === 'products' ? (name) => `/panel/consultas${query({ q: name })}` : undefined} /> : items ? <p className="text-muted">Aquí verás qué es lo que más preguntan.</p> : <div className="space-y-4">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-7" />)}</div>}
            </div>
          </Frame>
        </div>
      )}
    </section>
  );
}
