'use client';
import { IconGripVertical, IconPlus } from '@tabler/icons-react';
import Link from 'next/link';
import { useState } from 'react';
import { Covers, WHY, carries, drags, dropped, useCategoryOrder } from '@/components/category-parts';
import { Empty, Failed, LinkButton, Skeleton, Thumb, cx } from '@/components/ui';
import { sentenceCase } from '@/lib/copy';
import { plural } from '@/lib/format';
import { useCategories } from '@/lib/hooks';
import { onPage } from '@/lib/tree';

/** El catálogo como estantes: cada línea de negocio con lo que tiene dentro, en el orden de la página. */
export default function Categories() {
  const { data, error, isPending, refetch } = useCategories();
  const all = data ?? [];
  const move = useCategoryOrder(all);
  const [before, setBefore] = useState<string | null>();
  const states = onPage(all), lines = all.filter((c) => c.parentId === null);
  const away = [...states.values()].filter((s) => s.state !== 'shown').length;
  return (
    <>
      <header className="flex items-start gap-6">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl tracking-[-0.015em]">Categorías</h1>
          {all.length ? <p className="tnum mt-1 text-muted">{plural(lines.length, 'línea', 'líneas')} y {plural(all.length - lines.length, 'categoría', 'categorías')} dentro.{away ? ` ${away} no salen en la página.` : ''}<span className="pointer-coarse:hidden"> Arrastra para ordenar o pasar a otra línea.</span></p> : null}
        </div>
        <LinkButton href="/panel/categorias/nueva" variant="primary"><IconPlus size={16} aria-hidden />Nueva línea</LinkButton>
      </header>
      {error ? <Failed error={error} retry={() => void refetch()} /> : isPending ? (
        <div role="status" aria-label="Cargando" className="mt-6 space-y-8">{[0, 1, 2].map((i) => <div key={i} className="grid gap-6 border-t border-line pt-6 md:grid-cols-[14rem_1fr]"><Skeleton className="size-24" /><Skeleton className="h-36" /></div>)}</div>
      ) : lines.length ? (
        <ol className="mt-6" onDragOver={(e) => {
          if (!carries(e, 'line')) return;
          e.preventDefault();
          const at = (e.target as Element).closest<HTMLElement>('[data-line]');
          if (!at) return;
          const box = at.getBoundingClientRect(), i = lines.findIndex((c) => c.id === at.dataset.line);
          setBefore(e.clientY < box.top + box.height / 2 ? lines[i]!.id : lines[i + 1]?.id ?? null);
        }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setBefore(undefined); }}
          onDrop={(e) => { const id = dropped(e, 'line'); if (id) { e.preventDefault(); if (id !== before) void move(id, null, before ?? null); } setBefore(undefined); }}>
          {lines.map((line, i) => {
            const { state, published } = states.get(line.id)!, why = WHY[state];
            return (
              <li key={line.id} data-line={line.id} className={cx('relative grid gap-x-8 gap-y-4 border-t border-line py-6 md:grid-cols-[13rem_minmax(0,1fr)]', before === line.id && 'before:absolute before:inset-x-0 before:-top-0.5 before:h-[3px] before:rounded-full before:bg-brand', before === null && i === lines.length - 1 && 'after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:rounded-full after:bg-brand')}>
                <Link href={`/panel/categorias/${line.id}`} {...drags('line', line.id)} className="group relative flex cursor-grab items-center gap-4 self-start rounded-xl active:cursor-grabbing md:flex-col md:items-start md:gap-3">
                  <Thumb src={line.imageUrl} className={cx('size-20 rounded-xl border-0! bg-canvas transition-shadow duration-150 group-hover:shadow-[0_0_0_2px_var(--color-ink)] md:size-28', Boolean(why) && '[&>img]:opacity-40 [&>img]:grayscale')} />
                  <span className="min-w-0">
                    <span className={cx('block text-base leading-snug font-semibold text-balance', why ? 'text-muted' : 'text-ink')}>{sentenceCase(line.name)}</span>
                    <span className="tnum mt-0.5 block text-muted">{why ?? plural(published, 'producto', 'productos')}</span>
                  </span>
                  <IconGripVertical size={18} aria-hidden className="absolute top-0 -left-5 text-muted opacity-0 transition-opacity duration-150 group-hover:opacity-100 max-md:hidden" />
                </Link>
                <Covers parent={line} children={all.filter((c) => c.parentId === line.id)} states={states} all={all} move={move} />
              </li>
            );
          })}
        </ol>
      ) : <Empty title="No hay categorías" action={<LinkButton href="/panel/carga">Subir un Excel</LinkButton>}>Crea la primera línea, o súbelas junto con los productos.</Empty>}
    </>
  );
}
