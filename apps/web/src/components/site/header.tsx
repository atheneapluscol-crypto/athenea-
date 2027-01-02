'use client';
import { IconHome } from '@tabler/icons-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Install } from './app';
import { Answered } from './channels';
import { isHere } from '@/lib/ahead';

export interface NavLink { href: string; label: string }

/** En celular el menú va abajo (`tab-bar.tsx`), y esto se va al bajar para dejarle el espacio a lo que se mira. */
export function Header({ links }: { links: NavLink[] }) {
  const pathname = usePathname();
  const home = pathname === '/';
  const [past, setPast] = useState(false);

  // En la portada la barra empieza transparente y se vuelve sólida cuando el bloque inicial sale de vista
  useEffect(() => {
    const hero = home ? document.getElementById('portada') : null;
    if (!hero) return;
    const watch = new IntersectionObserver(([entry]) => setPast(!entry!.isIntersecting), { rootMargin: '-45% 0px 0px 0px' });
    watch.observe(hero);
    return () => watch.disconnect();
  }, [home]);
  const solid = !home || past;

  return (
    <header className={`site-header relative z-30 pt-(--top) text-white lg:sticky lg:top-0 transition-[background-color,box-shadow] duration-300 ${home ? '-mb-[calc(4rem+var(--top))]' : ''} ${solid ? 'bg-night shadow-[0_1px_0_rgb(255_255_255/0.08)]' : 'bg-transparent'}`}>
      <div className="flex h-16 w-full items-center justify-between gap-6 px-5 md:px-8 lg:justify-center lg:px-10">
        {!home ? (
          <Link href="/" className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full text-base font-medium text-mist transition-colors duration-200 hover:text-white lg:hidden">
            <IconHome size={20} aria-hidden />
            Inicio
          </Link>
        ) : <span className="lg:hidden" />}
        <nav aria-label="Principal" className="hidden items-center gap-1 lg:flex">
          {links.map((l) => <Link key={l.href} href={l.href} aria-current={isHere(pathname, l.href) ? 'page' : undefined} className="inline-flex h-10 items-center rounded-full px-3 text-base whitespace-nowrap text-mist transition-colors duration-200 hover:text-white aria-[current=page]:font-medium aria-[current=page]:text-white xl:px-3.5">{l.label}{l.href === '/soporte' ? <Answered className="ml-1.5 bg-cyan" /> : null}</Link>)}
        </nav>
        <Install />
      </div>
    </header>
  );
}
