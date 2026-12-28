'use client';
import { IconMenu2, IconX } from '@tabler/icons-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Contact } from './channels';
import { small } from '@/lib/picture';

/** `under`: lo que también es de esa sección aunque su dirección empiece por otra. */
export interface NavLink { href: string; label: string; under?: string }

export function Header({ links, logo }: { links: NavLink[]; logo: string | null }) {
  const pathname = usePathname();
  const home = pathname === '/';
  const [past, setPast] = useState(false);
  const menu = useRef<HTMLDialogElement>(null);

  // En la portada el logo gigante ya está en pantalla: el pequeño aparece cuando aquel sale
  useEffect(() => {
    const hero = home ? document.getElementById('portada') : null;
    if (!hero) return;
    const watch = new IntersectionObserver(([entry]) => setPast(!entry!.isIntersecting), { rootMargin: '-45% 0px 0px 0px' });
    watch.observe(hero);
    return () => watch.disconnect();
  }, [home]);
  const solid = !home || past;
  const close = () => menu.current?.close();
  const owner = links.find((l) => l.under && pathname.startsWith(l.under))?.href;
  const current = (href: string) => ((owner ? href === owner : pathname === href || (href === '/catalogo' && /^\/(categoria|producto|buscar)(\/|$)/.test(pathname)) || (href !== '/' && pathname.startsWith(`${href}/`))) ? 'page' : undefined);

  const brand = logo
    ? <img src={small(logo)} alt="ATHENEA+" className="size-10 rounded-full object-cover" />
    : <img src="/brand/wordmark.svg" alt="ATHENEA+" width={122} height={35} className="h-[35px] w-auto" />;

  return (
    <header className={`sticky top-0 z-30 text-white transition-[background-color,box-shadow] duration-300 ${home ? '-mb-16' : ''} ${solid ? 'bg-night shadow-[0_1px_0_rgb(255_255_255/0.08)]' : 'bg-transparent'}`}>
      <div className="mx-auto flex h-16 w-full max-w-[78rem] items-center gap-6 px-5 md:px-10">
        <Link href="/" aria-label="ATHENEA+, inicio" className={`-ml-1 shrink-0 rounded p-1 transition-[opacity,transform] duration-300 ${solid ? '' : 'pointer-events-none -translate-y-1 opacity-0'}`} tabIndex={solid ? undefined : -1} aria-hidden={!solid}>{brand}</Link>
        <nav aria-label="Principal" className="ml-auto hidden items-center gap-1 lg:flex">
          {links.map((l) => <Link key={l.href} href={l.href} aria-current={current(l.href)} className="rounded-full px-3 py-2 text-base xl:px-3.5 text-mist transition-colors duration-200 hover:text-white aria-[current=page]:text-white">{l.label}</Link>)}
          <Contact className="ml-3 inline-flex h-10 items-center gap-2 rounded-full border border-white/25 px-4 text-base font-medium transition-colors duration-200 hover:border-white/60 hover:bg-white/8">Escríbenos</Contact>
        </nav>
        <button type="button" onClick={() => menu.current?.showModal()} aria-label="Abrir menú" className="-mr-2.5 ml-auto grid size-11 place-items-center rounded-full lg:hidden"><IconMenu2 size={24} aria-hidden /></button>
      </div>

      <dialog ref={menu} aria-label="Menú" onClick={(e) => { if (e.target === e.currentTarget) close(); }} className="site-menu m-0 h-dvh max-h-none w-full max-w-none bg-night text-white">
        <div className="flex h-full flex-col px-5 pb-[max(2rem,env(safe-area-inset-bottom))]">
          <div className="flex h-16 items-center justify-between">
            <Link href="/" onClick={close} aria-label="ATHENEA+, inicio" className="-ml-1 rounded p-1">{brand}</Link>
            <button type="button" onClick={close} aria-label="Cerrar menú" className="-mr-2.5 grid size-11 place-items-center rounded-full"><IconX size={24} aria-hidden /></button>
          </div>
          <nav aria-label="Menú" className="mt-8 flex flex-col">
            {links.map((l) => <Link key={l.href} href={l.href} onClick={close} aria-current={current(l.href)} className="border-t border-white/12 py-4 font-display text-piece last:border-b aria-[current=page]:text-cyan">{l.label}</Link>)}
          </nav>
          <Contact className="mt-auto inline-flex h-12 items-center justify-center gap-2 rounded-full bg-cyan font-medium text-night">Escríbenos</Contact>
        </div>
      </dialog>
    </header>
  );
}
