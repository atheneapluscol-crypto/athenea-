'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Install } from './app';
import { Contact } from './channels';
import { isHere } from '@/lib/ahead';
import { small } from '@/lib/picture';

export interface NavLink { href: string; label: string }

/** En celular el menú va abajo (`tab-bar.tsx`), y esto se va al bajar para dejarle el espacio a lo que se mira. */
export function Header({ links, logo }: { links: NavLink[]; logo: string | null }) {
  const pathname = usePathname();
  const home = pathname === '/';
  const [past, setPast] = useState(false);

  // En la portada el logo gigante ya está en pantalla: el pequeño aparece cuando aquel sale
  useEffect(() => {
    const hero = home ? document.getElementById('portada') : null;
    if (!hero) return;
    const watch = new IntersectionObserver(([entry]) => setPast(!entry!.isIntersecting), { rootMargin: '-45% 0px 0px 0px' });
    watch.observe(hero);
    return () => watch.disconnect();
  }, [home]);
  const solid = !home || past;

  const brand = logo
    ? <img src={small(logo)} alt="ATHENEA+" className="size-10 rounded-full object-cover" />
    : <img src="/brand/wordmark.svg" alt="ATHENEA+" width={122} height={35} className="h-[35px] w-auto" />;

  return (
    <header className={`site-header relative z-30 pt-(--top) text-white lg:sticky lg:top-0 transition-[background-color,box-shadow] duration-300 ${home ? '-mb-[calc(4rem+var(--top))]' : ''} ${solid ? 'bg-night shadow-[0_1px_0_rgb(255_255_255/0.08)]' : 'bg-transparent'}`}>
      <div className="mx-auto flex h-16 w-full max-w-[78rem] items-center gap-6 px-5 md:px-10">
        <Link href="/" aria-label="ATHENEA+, inicio" className={`-ml-1 shrink-0 rounded p-1 transition-[opacity,transform] duration-300 ${solid ? '' : 'pointer-events-none -translate-y-1 opacity-0'}`} tabIndex={solid ? undefined : -1} aria-hidden={!solid}>{brand}</Link>
        <nav aria-label="Principal" className="ml-auto hidden items-center gap-1 lg:flex">
          {links.map((l) => <Link key={l.href} href={l.href} aria-current={isHere(pathname, l.href) ? 'page' : undefined} className="rounded-full px-3 py-2 text-base xl:px-3.5 text-mist transition-colors duration-200 hover:text-white aria-[current=page]:text-white">{l.label}</Link>)}
          <Contact className="ml-3 inline-flex h-10 items-center gap-2 rounded-full border border-white/25 px-4 text-base font-medium transition-colors duration-200 hover:border-white/60 hover:bg-white/8">Escríbenos</Contact>
        </nav>
        <Install />
      </div>
    </header>
  );
}
