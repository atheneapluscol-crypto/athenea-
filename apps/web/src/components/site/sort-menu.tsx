'use client';
import { IconCheck, IconChevronDown } from '@tabler/icons-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useOptimistic, useRef, useState, useTransition, type KeyboardEvent } from 'react';
import { listingUrl, type Sort, SORTS } from '@/lib/listing-url';

/** Menú propio: el del sistema se ve distinto en cada equipo. Se maneja con el teclado igual que aquel. */
export function SortMenu({ value, category, q }: { value: Sort; category?: string; q: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [shown, setShown] = useOptimistic(value);
  const root = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const items = () => [...(root.current?.querySelectorAll<HTMLElement>('[role=menuitemradio]') ?? [])];
  const close = () => { setOpen(false); button.current?.focus({ preventScroll: true }); };

  /** En una búsqueda, el orden de siempre es otro: de lo más parecido a lo menos. */
  const name = (sort: Sort) => (q && sort === 'default' ? 'Más parecidos' : SORTS[sort].label);
  const to = (sort: Sort) => listingUrl({ category, q, sort });
  /** Con la intención de ordenar basta: mientras se elige, los cuatro órdenes ya vienen en camino. Una búsqueda no, esa se arma en cada visita. */
  const ahead = () => { if (!q) for (const sort of Object.keys(SORTS) as Sort[]) if (sort !== value) router.prefetch(to(sort)); };

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('[aria-checked=true]')?.focus({ preventScroll: true });
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const pick = (sort: Sort) => {
    close();
    if (sort === shown) return;
    start(() => { setShown(sort); router.push(to(sort), { scroll: false }); });
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Tab') { setOpen(false); return; }
    const list = items(), at = list.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: (at + 1) % list.length, ArrowUp: (at - 1 + list.length) % list.length, Home: 0, End: list.length - 1 }[e.key];
    if (to === undefined && e.key !== 'Escape') return;
    e.preventDefault();
    if (to === undefined) close(); else list[to]?.focus();
  };

  return (
    <div ref={root} className="relative flex items-center gap-2.5">
      <span aria-hidden className="text-muted max-sm:hidden">Ordenar por</span>
      <button
        ref={button} type="button" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} aria-busy={pending} aria-label={`Ordenar por: ${name(shown)}`}
        onPointerEnter={ahead} onFocus={ahead} onClick={() => setOpen(!open)} onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setOpen(true); } }}
        className="group inline-flex h-11 items-center gap-2 rounded-full border border-line-strong bg-white pr-3.5 pl-4.5 font-medium text-ink transition-colors duration-200 hover:border-ink/40 aria-expanded:border-ink"
      >
        {name(shown)}<IconChevronDown size={20} aria-hidden className="text-muted transition-transform duration-200 ease-out group-aria-expanded:rotate-180" />
      </button>
      {open ? (
        <div role="menu" id={id} aria-label="Ordenar por" onKeyDown={keys} className="sort-menu absolute top-full right-0 z-20 mt-2 w-60 rounded-2xl border border-line bg-white p-1.5">
          {(Object.keys(SORTS) as Sort[]).map((sort) => (
            <button key={sort} type="button" role="menuitemradio" aria-checked={sort === shown} tabIndex={-1} onClick={() => pick(sort)} className="flex h-11 w-full items-center justify-between rounded-[0.625rem] px-3.5 text-left text-text transition-colors duration-100 outline-none hover:bg-ice focus-visible:bg-ice aria-checked:font-medium aria-checked:text-ink">
              {name(sort)}{sort === shown ? <IconCheck size={20} aria-hidden className="text-brand" /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
