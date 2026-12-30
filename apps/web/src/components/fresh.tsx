'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { mayReload } from '@/lib/recovery';
import { pageChange } from '@/lib/version';

const PAUSE = 15_000;
/** Recargar no le quita nada a nadie: no está en el panel, ni viendo un video, ni escribiendo. */
const free = () => { const field = document.activeElement; return !window.location.pathname.startsWith('/panel') && !document.querySelector('iframe') && !((field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) && field.value); };

/**
 * Una pestaña que queda abierta seguiría para siempre con la versión con la que se abrió. Si ya hay otra,
 * se actualiza al volver a ella, o en el siguiente enlace. En el panel solo en el siguiente enlace.
 */
export function Fresh() {
  const pathname = usePathname();
  const state = useRef({ stale: false, last: 0 });
  const check = async () => {
    const now = state.current;
    if (now.stale || Date.now() - now.last < PAUSE) return;
    now.last = Date.now();
    const version = await fetch('/version', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''), () => '');
    now.stale = version !== '' && version !== process.env.VERSION;
  };

  useEffect(() => {
    const back = async () => { if (document.visibilityState !== 'visible') return; await check(); if (state.current.stale && free() && mayReload(() => window.sessionStorage)) window.location.reload(); };
    const click = (e: MouseEvent) => {
      const link = state.current.stale ? (e.target as Element).closest?.('a[href]') as HTMLAnchorElement | null : null;
      const to = link && pageChange({ href: link.href, target: link.target, download: link.hasAttribute('download'), button: e.button, modified: e.metaKey || e.ctrlKey || e.shiftKey || e.altKey }, window.location.href);
      if (!to) return;
      e.preventDefault(); e.stopImmediatePropagation();
      window.location.assign(to);
    };
    // También al abrir: el navegador puede restaurar una pestaña con la página que tenía guardada
    const first = setTimeout(back, 1500);
    document.addEventListener('visibilitychange', back);
    window.addEventListener('pageshow', back);
    window.addEventListener('click', click, true);
    return () => { clearTimeout(first); document.removeEventListener('visibilitychange', back); window.removeEventListener('pageshow', back); window.removeEventListener('click', click, true); };
  }, []);
  useEffect(() => { if (state.current.last) void check(); }, [pathname]);
  return null;
}
