'use client';
import {
  IconBook2, IconCalendarEvent, IconCategory, IconFileSpreadsheet, IconHome, IconLogout, IconMenu2, IconMessageCircle, IconPackage, IconPalette, IconReceipt2, IconSchool, IconUserCircle, IconUserPlus, IconUsers, IconX, type Icon,
} from '@tabler/icons-react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Section, SessionUser } from '@athenea/contracts';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Toaster, toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { count } from '@/lib/format';
import { useDashboard } from '@/lib/hooks';
import { GROUPS, SECTION_NAMES, useMe, visible, wear } from '@/lib/taste';
import { useTogether } from '@/lib/together';
import { Assistant } from './assistant';
import { Avatar } from './avatar';
import { Cursors, Present } from './together';
import { Button, Failed, cx } from './ui';

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 15_000, retry: (n, e) => n < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500) } },
  }));
  return (
    <QueryClientProvider client={client}>
      {children}
      <Toaster position="top-center" style={{ fontFamily: 'inherit', '--normal-bg': 'var(--color-sheet)', '--normal-text': 'var(--color-ink)', '--normal-border': 'var(--color-line)' } as CSSProperties} toastOptions={{ style: { fontFamily: 'inherit', borderRadius: 12 }, classNames: { description: 'text-muted!' } }} />
    </QueryClientProvider>
  );
}

export const Brand = () => (
  <span className="flex items-center gap-2.5">
    <img src="/brand/emblema.webp" alt="" width={32} height={32} className="size-8 rounded-full" />
    <span className="text-lg font-semibold tracking-[-0.01em] text-ink">ATHENEA<span className="text-mark">+</span></span>
  </span>
);

export const SECTION_ICONS: Record<Section, Icon> = { soporte: IconMessageCircle, consultas: IconReceipt2, aspirantes: IconSchool, referidos: IconUserPlus, productos: IconPackage, categorias: IconCategory, carga: IconFileSpreadsheet, capacitaciones: IconBook2, sesiones: IconCalendarEvent };
type Item = { href: string; label: string; icon: Icon; badge?: number; badgeLabel?: string };

function Nav({ user, onNavigate }: { user: SessionUser; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { data } = useDashboard();
  const { menu, menuHidden } = user.preferences;
  const badges: Partial<Record<Section, Pick<Item, 'badge' | 'badgeLabel'>>> = { soporte: { badge: data?.support?.pending, badgeLabel: 'por atender' }, aspirantes: { badge: data?.applicants.NEW, badgeLabel: 'nuevos' }, referidos: { badge: data?.referrals.NEW, badgeLabel: 'nuevos' }, productos: { badge: data?.products.noReview, badgeLabel: 'por revisar' } };
  const groups: { label: string; items: Item[] }[] = [
    ...GROUPS.map(({ label, sections }, i) => ({ label, items: [
      ...(i === 0 ? [{ href: '/panel', label: 'Resumen', icon: IconHome }] : []),
      ...visible(menu, menuHidden).filter((s) => sections.includes(s)).map((s) => ({ href: `/panel/${s}`, label: SECTION_NAMES[s], icon: SECTION_ICONS[s], ...badges[s] })),
    ] })),
    { label: 'Cuenta', items: [{ href: '/panel/perfil', label: 'Perfil', icon: IconUserCircle }, ...(user.role === 'MEMBER' ? [] : [{ href: '/panel/personas', label: 'Personas', icon: IconUsers }]), { href: '/panel/personalizacion', label: 'Personalización', icon: IconPalette }] },
  ].filter((g) => g.items.length);
  return (
    <nav aria-label="Panel" className="flex flex-col gap-6">
      {groups.map((group) => (
        <div key={group.label}>
          <p className="mb-1.5 px-3 text-xs text-muted">{group.label}</p>
          <ul className="flex flex-col gap-0.5">
            {group.items.map(({ href, label, icon: I, badge, badgeLabel }) => {
              const active = href === '/panel' ? pathname === href : pathname.startsWith(href);
              return (
                <li key={href}>
                  <Link href={href} onClick={onNavigate} aria-current={active ? 'page' : undefined}
                    className={cx('flex h-9 items-center gap-2.5 rounded-lg border px-3 font-medium transition-colors duration-150 pointer-coarse:h-11', active ? 'border-line bg-sheet text-ink shadow-button' : 'border-transparent text-muted hover:bg-ink/5 hover:text-ink')}>
                    <I size={18} stroke={1.7} className={active ? 'text-brand' : undefined} aria-hidden />{label}
                    {badge ? <span className="tnum ml-auto text-xs" title={`${count(badge)} ${badgeLabel}`}>{count(badge)}<span className="sr-only"> {badgeLabel}</span></span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Account({ user, onNavigate }: { user: SessionUser; onNavigate?: () => void }) {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const leave = async () => {
    setLeaving(true);
    try { await api('/auth/logout', { method: 'POST' }); } catch (cause) {
      // Decir que salió sin haber salido dejaría el panel abierto para el siguiente que use este equipo
      if (!(cause instanceof ApiError && cause.status === 401)) { setLeaving(false); toast.error('No se pudo cerrar la sesión. Revisa el internet e intenta de nuevo.'); return; }
    }
    sessionStorage.removeItem(OPENED); router.replace('/panel/entrar');
  };
  return (
    <div className="flex items-center gap-1 rounded-xl border border-line bg-sheet p-1.5">
      <Link href="/panel/perfil" onClick={onNavigate} title="Tu perfil" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1 transition-colors duration-150 hover:bg-ink/5">
        <Avatar user={user} className="size-8 rounded-lg text-xs" />
        <span className="min-w-0"><span className="block truncate font-medium text-ink">{user.name}</span><span className="block truncate text-xs text-muted">Tu perfil</span></span>
      </Link>
      <Button variant="ghost" size="icon" loading={leaving} aria-label="Cerrar sesión" title="Cerrar sesión" onClick={leave}>{leaving ? null : <IconLogout size={17} />}</Button>
    </div>
  );
}

/** En esta pestaña ya se abrió el panel: después de eso, Resumen es Resumen. */
const OPENED = 'athenea-abierto';

/** Si no cabe, se desplaza el menú; la cuenta queda siempre a la vista. */
const MENU = '-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pt-4 pb-1 [scrollbar-width:thin]';

export function Shell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const menu = useRef<HTMLDialogElement>(null);
  const { data: user, error, refetch } = useMe(), pathname = usePathname();
  const expired = error instanceof ApiError && error.status === 401;
  useEffect(() => { if (expired) router.replace(`/panel/entrar?volver=${encodeURIComponent(window.location.pathname + window.location.search)}`); }, [expired, router]);
  const { theme, accent, size, start, menuHidden } = user?.preferences ?? {}, known = Boolean(user);
  useLayoutEffect(() => { if (theme && accent && size) wear({ theme, accent, size }); }, [theme, accent, size]);
  useTogether(known && !expired);
  // Al abrir el panel se llega a la sección preferida
  const [arrived, setArrived] = useState(false);
  useLayoutEffect(() => {
    if (!known || arrived) return;
    const first = !sessionStorage.getItem(OPENED); sessionStorage.setItem(OPENED, '1');
    if (first && window.location.pathname === '/panel' && start && start !== 'resumen' && !menuHidden?.includes(start)) router.replace(`/panel/${start}`); else setArrived(true);
  }, [known, arrived, start, menuHidden, router]);
  useEffect(() => { if (pathname !== '/panel') setArrived(true); }, [pathname]);
  if (error && !expired) return <main className="grid min-h-dvh place-items-center"><Failed error={error} retry={() => void refetch()} /></main>;
  if (!user || expired || !arrived) return <main className="min-h-dvh" aria-busy="true" />;
  return (
    <div className="lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <a href="#contenido" className="sr-only z-50 rounded-lg bg-ink px-3 py-2 text-sheet focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Ir al contenido</a>
      {/* Por encima del contenido: así el navegador lo pinta todo en una sola capa y no una por cada fila de productos */}
      <aside className="sticky top-0 z-10 hidden h-dvh flex-col gap-3 px-3 pt-6 pb-3 lg:flex">
        <div className="flex h-9 items-center justify-between"><Link href="/panel" className="rounded-lg px-2" aria-label="ATHENEA+, resumen"><Brand /></Link><Present me={user.id} /></div>
        <div className={MENU}><Nav user={user} /></div><Account user={user} />
      </aside>
      <div className="flex items-center justify-between px-4 py-3 lg:hidden">
        <Brand /><span className="flex items-center gap-1"><Present me={user.id} align="right" /><Button variant="ghost" size="icon" aria-label="Abrir menú" onClick={() => menu.current?.showModal()}><IconMenu2 size={20} /></Button></span>
      </div>
      <dialog ref={menu} aria-label="Menú" onClick={(e) => { if (e.target === menu.current) menu.current?.close(); }} className="m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-canvas p-0 shadow-float">
        <div className="flex h-full flex-col gap-3 p-3 pt-4">
          <div className="flex items-center justify-between pl-2"><Brand /><Button variant="ghost" size="icon" aria-label="Cerrar menú" onClick={() => menu.current?.close()}><IconX size={18} /></Button></div>
          <div className={MENU}><Nav user={user} onNavigate={() => menu.current?.close()} /></div><Account user={user} onNavigate={() => menu.current?.close()} />
        </div>
      </dialog>
      <main id="contenido" className="min-h-[calc(100dvh-4rem)] rounded-t-2xl border border-line bg-sheet px-5 pt-6 shadow-sheet sm:px-8 sm:pt-7 lg:my-2.5 lg:mr-2.5 lg:min-h-[calc(100dvh-1.25rem)] lg:rounded-2xl">
        <div className="mx-auto max-w-[80rem] pb-8">{children}</div>
      </main>
      <Assistant />
      <Cursors />
    </div>
  );
}
