'use client';
import { IconArrowLeft } from '@tabler/icons-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { sentenceCase } from '@/lib/copy';
import { count } from '@/lib/format';
import { useCategories } from '@/lib/hooks';
import { flatten, onPage } from '@/lib/tree';
import { WHY } from './category-parts';
import { matches } from './picker';
import { Search, Skeleton, Thumb, cx } from './ui';

export function CategoryTree({ current }: { current: string }) {
  const { data } = useCategories();
  const [q, setQ] = useState('');
  const active = useRef<HTMLAnchorElement>(null);
  const states = onPage(data ?? []);
  const items = flatten(data ?? []).filter((i) => !q || matches({ value: '', label: i.path }, q));
  const ready = Boolean(data);
  useEffect(() => { active.current?.scrollIntoView({ block: 'nearest' }); }, [current, ready]);
  return (
    <aside aria-label="Lista de categorías" className="sticky top-6 flex h-[calc(100dvh-3.75rem)] flex-col self-start max-xl:hidden">
      <Link href="/panel/categorias" className="mb-3 -ml-1 inline-flex h-9 items-center gap-1.5 self-start rounded-lg px-1 font-medium text-ink hover:text-brand"><IconArrowLeft size={18} aria-hidden />Todas las categorías</Link>
      <Search value={q} onSearch={setQ} placeholder="Buscar" />
      <div className="mt-3 -mr-3 min-h-0 flex-1 overflow-y-auto border-t border-line pt-2 pr-2 [scrollbar-width:thin]">
        {data ? items.length ? (
          <ul>
            {items.map(({ category: c, depth }) => {
              const here = c.id === current, { state, published } = states.get(c.id)!;
              return (
                <li key={c.id} className={depth === 0 && !q ? 'not-first:mt-3' : undefined}>
                  <Link ref={here ? active : undefined} href={`/panel/categorias/${c.id}`} aria-current={here ? 'true' : undefined} title={WHY[state] ?? undefined} style={{ paddingLeft: `${0.5 + (q ? 0 : depth) * 0.875}rem` }}
                    className={cx('flex scroll-my-2 items-center gap-2.5 rounded-lg py-1 pr-2.5 -outline-offset-2 transition-colors duration-150', here ? 'bg-brand-wash' : 'hover:bg-canvas')}>
                    <Thumb src={c.imageUrl} className={cx('size-8', state !== 'shown' && '[&>img]:opacity-40 [&>img]:grayscale')} />
                    <span className={cx('min-w-0 flex-1 truncate', state === 'shown' ? 'text-ink' : 'text-muted', depth === 0 ? 'font-semibold' : 'font-medium')}>{sentenceCase(c.name)}</span>
                    <span className="tnum text-xs text-muted">{state === 'shown' ? count(published) : <span className="sr-only">{WHY[state]}</span>}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : <p className="px-2 py-6 text-muted">Nada coincide.</p> : <div className="space-y-2 pt-1">{Array.from({ length: 12 }, (_, i) => <Skeleton key={i} className="h-9" />)}</div>}
      </div>
    </aside>
  );
}
