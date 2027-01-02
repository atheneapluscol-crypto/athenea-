'use client';
import { IconClipboardList, IconHome, IconLayoutGrid, IconMessageCircle, IconSchool, IconUsers, type Icon } from '@tabler/icons-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { MouseEvent, ReactNode } from 'react';
import { isHere } from '@/lib/ahead';
import { Answered } from './channels';

const TAB = 'group flex h-14 flex-auto flex-col items-center justify-center gap-1 px-0.5 whitespace-nowrap text-mist -outline-offset-2 aria-[current=page]:text-white';
const Mark = ({ children, look = 'group-aria-[current=page]:bg-white/12 group-aria-[current=page]:text-cyan' }: { children: ReactNode; look?: string }) => <span className={`grid h-7 w-12 place-items-center rounded-full transition-colors duration-200 ${look}`}>{children}</span>;

/** Tocar la pestaña donde ya se está sube al comienzo, como en cualquier app. */
const toTop = (e: MouseEvent, href: string) => { if (location.pathname + location.hash === href) { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }); } };
/** En celular, lo que más se usa queda siempre bajo el pulgar. Lo demás está en el pie. */
export function TabBar({ tools }: { tools: boolean }) {
  const pathname = usePathname();
  const tabs: [string, string, Icon][] = [
    ['/', 'Inicio', IconHome], ['/catalogo', 'Catálogo', IconLayoutGrid], ['/capacitaciones', 'Capacitaciones', IconSchool],
    // Sin gestiones publicadas, su lugar es de Referidos
    tools ? ['/#gestiones', 'Gestiones', IconClipboardList] : ['/referidos', 'Referidos', IconUsers],
  ];
  return (
    <nav aria-label="Navegación" className="tab-bar fixed inset-x-0 bottom-0 z-30 flex border-t border-white/10 bg-night px-1 lg:hidden">
      {tabs.map(([href, label, Icon]) => <Link key={href} href={href} transitionTypes={['tab']} onClick={(e) => toTop(e, href)} aria-current={isHere(pathname, href) ? 'page' : undefined} className={TAB}><Mark><Icon size={24} aria-hidden /></Mark>{label}</Link>)}
      <Link href="/soporte" transitionTypes={['tab']} onClick={(e) => toTop(e, '/soporte')} aria-current={isHere(pathname, '/soporte') ? 'page' : undefined} className={TAB}><Mark look="relative bg-cyan text-night"><IconMessageCircle size={24} aria-hidden /><Answered className="absolute -top-0.5 right-1.5 bg-white ring-2 ring-night" /></Mark>Soporte</Link>
    </nav>
  );
}
