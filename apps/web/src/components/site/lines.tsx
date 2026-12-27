'use client';
import { IconArrowRight } from '@tabler/icons-react';
import Link from 'next/link';
import { useState } from 'react';
import { Photo } from './parts';

export interface Line { slug: string; name: string; detail: string; imageUrl: string | null }

/** Índice de líneas de negocio. En computador, la imagen de la línea señalada se descubre al lado. */
export function Lines({ lines }: { lines: Line[] }) {
  const [[active, previous], setShown] = useState([0, 0]);
  const show = (i: number) => setShown(([now, before]) => (i === now ? [now, before] : [i, now]));
  const withImages = lines.some((l) => l.imageUrl);
  return (
    <div className={withImages ? 'grid grid-cols-[minmax(0,1fr)] items-start gap-x-16 lg:grid-cols-[minmax(0,1fr)_26rem]' : ''}>
      <ul className="border-b border-line">
        {lines.map((line, i) => (
          <li key={line.slug} className="border-t border-line">
            <Link href={`/categoria/${line.slug}`} onPointerEnter={() => show(i)} onFocus={() => show(i)} data-active={i === active} className="group flex items-center gap-6 py-5 md:py-6">
              <span className="min-w-0 flex-1">
                <span className="block font-display text-[clamp(1.375rem,1rem+1.7vw,2.25rem)] leading-tight font-medium tracking-[-0.025em] text-ink transition-colors duration-200 group-hover:text-brand">{line.name}</span>
                <span className="mt-1 block truncate text-muted">{line.detail}</span>
              </span>
              <IconArrowRight size={24} aria-hidden className="shrink-0 text-line-strong transition-[color,transform] duration-300 ease-out group-hover:translate-x-1 group-hover:text-brand lg:group-data-[active=true]:text-brand" />
            </Link>
          </li>
        ))}
      </ul>
      {withImages ? (
        <div aria-hidden className="sticky top-24 hidden aspect-square overflow-hidden rounded-2xl bg-night lg:block">
          {lines.map((line, i) => line.imageUrl ? (
            <div key={line.slug} className={`line-photo absolute inset-0 ${i === active ? 'z-2' : i === previous ? 'z-1' : 'z-0 opacity-0'}`} data-reveal={i === active && active !== previous}>
              <Photo src={line.imageUrl} alt="" sizes="26rem" />
            </div>
          ) : null)}
        </div>
      ) : null}
    </div>
  );
}
