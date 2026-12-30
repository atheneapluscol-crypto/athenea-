'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { api } from './api';
import type { Category, Dashboard } from './types';

/** Filtros en la URL: recargar, volver atrás o compartir el enlace conserva la vista. */
export function useUrlState() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const set = useCallback((changes: Record<string, string | number | undefined>) => {
    const next = new URLSearchParams(window.location.search);
    if (!('page' in changes)) next.delete('page');
    for (const [key, value] of Object.entries(changes)) { if (value === undefined || value === '') next.delete(key); else next.set(key, String(value)); }
    router.replace(`${pathname}${next.size ? `?${next}` : ''}`, { scroll: false });
  }, [pathname, router]);
  return [params, set] as const;
}

/** Guarda, avisa y refresca lo afectado. Los errores siempre se muestran. */
export function useSave<I, O = void>(run: (input: I) => Promise<O>, { done, refresh, onSuccess }: { done?: string; refresh: string[]; onSuccess?: (output: O, input: I) => void }) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: async (output, input) => {
      if (done) toast.success(done);
      onSuccess?.(output, input);
      await Promise.all(refresh.map((key) => client.invalidateQueries({ queryKey: [key] })));
    },
    onError: (error) => toast.error(error.message),
  });
}

export const useCategories = () => useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/admin/catalog/categories') });
/** Cada cuánto pregunta el panel, mientras se está mirando, por lo que llega de la página. */
export const INCOMING = 15_000;
export const useDashboard = () => useQuery({ queryKey: ['dashboard'], queryFn: () => api<Dashboard>('/admin/dashboard'), refetchInterval: INCOMING });

/** Los avisos que quedan después de tocar esos campos: lo que se corrige deja de estar en rojo enseguida. */
export const without = (errors: Record<string, string>, touched: object) => (Object.keys(touched).some((key) => key in errors) ? Object.fromEntries(Object.entries(errors).filter(([key]) => !(key in touched))) : errors);

/** Si la pieza sigue en pantalla cuando termina lo que estaba esperando. */
export function useAlive() {
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  return alive;
}

const LOSE = 'Tienes cambios sin guardar. ¿Salir y perderlos?';
/** El paso de Atrás o Adelante que quedó esperando la respuesta, y si ya se está dando. */
let paused: { to: string; key: string } | undefined, going = false;
/**
 * Con `onLeave`, la pantalla pregunta a su manera a dónde se iba; sin él, pregunta el navegador.
 * Devuelve cómo irse después de preguntar: si fue con Atrás, retoma ese mismo paso, sin sumarle otro al historial.
 */
export function useUnsavedGuard(dirty: boolean, onLeave?: (href: string) => void) {
  const leave = useRef(onLeave), router = useRouter();
  useEffect(() => { leave.current = onLeave; });
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    // Los enlaces internos no recargan la página, así que se preguntan aparte
    const click = (e: MouseEvent) => {
      const link = (e.target as Element).closest('a[href]');
      if (link) paused = undefined;
      if (link && !link.hasAttribute('download') && link.getAttribute('target') !== '_blank' && !e.ctrlKey && !e.metaKey && (leave.current || !window.confirm(LOSE))) { e.preventDefault(); e.stopPropagation(); leave.current?.(link.getAttribute('href')!); }
    };
    // Atrás y adelante tampoco recargan. El navegador solo deja detenerlos una vez por cada toque, así que nadie queda atrapado
    const travel = (e: NavigateEvent) => {
      if (going || e.navigationType !== 'traverse' || !e.cancelable) return;
      const { pathname, search, hash } = new URL(e.destination.url);
      if (pathname === window.location.pathname || (!leave.current && window.confirm(LOSE))) return;
      e.preventDefault(); paused = { to: pathname + search + hash, key: e.destination.key }; leave.current?.(paused.to);
    };
    window.addEventListener('beforeunload', warn);
    document.addEventListener('click', click, true);
    window.navigation?.addEventListener('navigate', travel);
    return () => { window.removeEventListener('beforeunload', warn); document.removeEventListener('click', click, true); window.navigation?.removeEventListener('navigate', travel); };
  }, [dirty]);
  return useCallback((to: string) => {
    const step = paused?.to === to ? paused.key : undefined; paused = undefined;
    if (!step || !window.navigation?.entries().some((entry) => entry.key === step)) { router.push(to); return; }
    going = true;
    void Promise.resolve(window.navigation.traverseTo(step).finished).catch(() => undefined).finally(() => { going = false; });
  }, [router]);
}
