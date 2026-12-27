'use client';
import {
  IconBook2, IconBrandWhatsapp, IconCalendarEvent, IconCategory, IconFileSpreadsheet, IconHome, IconKey, IconLogout, IconMenu2, IconPackage, IconUserPlus, IconX, type Icon,
} from '@tabler/icons-react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import type { SessionUser } from '@athenea/contracts';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Toaster, toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { count } from '@/lib/format';
import { useDashboard } from '@/lib/hooks';
import { AccountDialog } from './account';
import { GOOGLE_PROBLEMS } from './google';
import { Button, Failed, cx } from './ui';

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 15_000, retry: (n, e) => n < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500) } },
  }));
  return (
    <QueryClientProvider client={client}>
      {children}
      <Toaster position="top-center" toastOptions={{ style: { fontFamily: 'inherit', borderRadius: 12, borderColor: 'var(--color-line)', color: 'var(--color-ink)' } }} />
    </QueryClientProvider>
  );
}

export const Brand = () => (
  <span className="flex items-center gap-2.5">
    <img src="/brand/emblema.webp" alt="" width={32} height={32} className="size-8 rounded-full" />
    <span className="text-lg font-semibold tracking-[-0.01em] text-ink">ATHENEA<span className="text-brand">+</span></span>
  </span>
);

type Item = { href: string; label: string; icon: Icon; badge?: number; badgeLabel?: string };

function Nav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { data } = useDashboard();
  const groups: { label: string; items: Item[] }[] = [
    { label: 'Negocio', items: [
      { href: '/panel', label: 'Resumen', icon: IconHome },
      { href: '/panel/consultas', label: 'Consultas', icon: IconBrandWhatsapp },
      { href: '/panel/referidos', label: 'Referidos', icon: IconUserPlus, badge: data?.referrals.NEW, badgeLabel: 'nuevos' },
      { href: '/panel/productos', label: 'Productos', icon: IconPackage, badge: data?.products.DRAFT, badgeLabel: 'por revisar' },
      { href: '/panel/categorias', label: 'Categorías', icon: IconCategory },
      { href: '/panel/carga', label: 'Carga masiva', icon: IconFileSpreadsheet },
    ] },
    { label: 'Contenido', items: [
      { href: '/panel/capacitaciones', label: 'Capacitaciones', icon: IconBook2 },
      { href: '/panel/sesiones', label: 'Sesiones en línea', icon: IconCalendarEvent },
    ] },
  ];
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

function Account({ user }: { user: SessionUser }) {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false), [open, setOpen] = useState(false);
  const leave = async () => { setLeaving(true); await api('/auth/logout', { method: 'POST' }).catch(() => undefined); router.replace('/panel/entrar'); };
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-line bg-sheet p-2 pl-3">
      <div className="min-w-0 flex-1"><p className="truncate font-medium text-ink">{user.name}</p><p className="truncate text-xs text-muted">{user.email}</p></div>
      <span className="flex shrink-0"><Button variant="ghost" size="icon" aria-label="Tu cuenta" title="Contraseña y Google" onClick={() => setOpen(true)}><IconKey size={17} /></Button>
      <Button variant="ghost" size="icon" loading={leaving} aria-label="Cerrar sesión" title="Cerrar sesión" onClick={leave}>{leaving ? null : <IconLogout size={17} />}</Button></span>
      {open ? <AccountDialog user={user} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const menu = useRef<HTMLDialogElement>(null);
  const { data: user, error, refetch } = useQuery({ queryKey: ['me'], queryFn: () => api<SessionUser>('/auth/me'), staleTime: 60_000, refetchOnWindowFocus: 'always' });
  const expired = error instanceof ApiError && error.status === 401;
  useEffect(() => { if (expired) router.replace(`/panel/entrar?volver=${encodeURIComponent(window.location.pathname + window.location.search)}`); }, [expired, router]);
  // De vuelta de Google, después de conectarlo desde la cuenta
  const inside = Boolean(user);
  useEffect(() => {
    const url = new URL(window.location.href), result = url.searchParams.get('google');
    if (!inside || !result) return;
    url.searchParams.delete('google'); window.history.replaceState(null, '', url);
    if (result === 'listo') toast.success('Google conectado', { description: 'Desde ahora puedes entrar con esa cuenta.' }); else toast.error(GOOGLE_PROBLEMS[result] ?? GOOGLE_PROBLEMS.fallo!);
  }, [inside]);
  if (error && !expired) return <main className="grid min-h-dvh place-items-center"><Failed error={error} retry={() => void refetch()} /></main>;
  if (!user || expired) return <main className="min-h-dvh" aria-busy="true" />;
  return (
    <div className="lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <a href="#contenido" className="sr-only z-50 rounded-lg bg-ink px-3 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Ir al contenido</a>
      <aside className="sticky top-0 hidden h-dvh flex-col gap-7 overflow-y-auto px-3 pt-6 pb-3 lg:flex">
        <Link href="/panel" className="self-start rounded-lg px-2" aria-label="ATHENEA+, resumen"><Brand /></Link>
        <Nav /><div className="mt-auto"><Account user={user} /></div>
      </aside>
      <div className="flex items-center justify-between px-4 py-3 lg:hidden">
        <Brand /><Button variant="ghost" size="icon" aria-label="Abrir menú" onClick={() => menu.current?.showModal()}><IconMenu2 size={20} /></Button>
      </div>
      <dialog ref={menu} aria-label="Menú" onClick={(e) => { if (e.target === menu.current) menu.current?.close(); }} className="m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-canvas p-0 shadow-float">
        <div className="flex h-full flex-col gap-6 p-3 pt-4">
          <div className="flex items-center justify-between pl-2"><Brand /><Button variant="ghost" size="icon" aria-label="Cerrar menú" onClick={() => menu.current?.close()}><IconX size={18} /></Button></div>
          <Nav onNavigate={() => menu.current?.close()} /><div className="mt-auto"><Account user={user} /></div>
        </div>
      </dialog>
      <main id="contenido" className="min-h-[calc(100dvh-4rem)] rounded-t-2xl border border-line bg-sheet px-5 pt-6 shadow-sheet sm:px-8 sm:pt-7 lg:my-2.5 lg:mr-2.5 lg:min-h-[calc(100dvh-1.25rem)] lg:rounded-2xl">
        <div className="mx-auto max-w-[80rem] pb-8">{children}</div>
      </main>
    </div>
  );
}
