'use client';
import { IconArrowLeft } from '@tabler/icons-react';
import Link from 'next/link';
import { useLayoutEffect, useState, type ReactNode } from 'react';

const LOOKS = { light: 'border-line bg-white text-ink', dark: 'border-white/10 bg-night text-white' };

/** La página de la que se viene, si el navegador lo dice y es de aquí. */
function previous(): URL | undefined {
  const nav = 'navigation' in window ? window.navigation : undefined, url = nav?.currentEntry ? nav.entries()[nav.currentEntry.index - 1]?.url : null;
  return url ? new URL(url) : undefined;
}

/**
 * En celular, la forma de volver, una sola en todo el catálogo: siempre arriba, dice a dónde lleva y dónde se está.
 * Si de ahí se venía, se vuelve al mismo punto de la lista. De una búsqueda, a sus resultados.
 */
export function Back({ href, to, title, look = 'light', children }: { href: string; to: string; title?: string; look?: keyof typeof LOOKS; children?: ReactNode }) {
  const [target, setTarget] = useState({ href, to });
  useLayoutEffect(() => {
    const from = previous(), q = from?.pathname === '/buscar' && !title ? from.searchParams.get('q') : null;
    if (from && q) setTarget({ href: `/buscar${from.search}`, to: `Resultados de “${q}”` });
  }, [title]);
  return (
    <div className={`back sticky top-(--top) z-20 border-b lg:hidden ${LOOKS[look]}`}>
      <div className="relative mx-auto flex h-16 max-w-[78rem] items-center gap-3.5 px-5 md:px-10">
        <IconArrowLeft size={24} aria-hidden className="shrink-0" />
        <div className="min-w-0 flex-1">
          <Link href={target.href} aria-label={`Volver a ${target.to}`} className={`block truncate -outline-offset-4 after:absolute after:inset-0 ${title ? `text-sm leading-tight ${look === 'light' ? 'text-muted' : 'text-mist'}` : 'font-medium'}`}
            onClick={(event) => {
              const from = previous(), path = target.href.split('?')[0]!;
              if (event.metaKey || event.ctrlKey || !from || (from.pathname !== path && !from.pathname.startsWith(`${path}/`))) return;
              event.preventDefault();
              history.back();
            }}>{target.to}</Link>
          {title ? <h1 className="truncate font-display text-item">{title}</h1> : null}
        </div>
        {children}
      </div>
    </div>
  );
}
