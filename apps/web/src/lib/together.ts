'use client';
import type { LiveInput, LiveOutput, LivePeer, Spot } from '@athenea/contracts';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { tab } from './api';
import { pieceOf, root, spotAt } from './spot';

/** Un tono por persona, con letra blanca encima. En el orden en que se reparten; son los que cuenta `COLORS` en la API. */
const HUES = [250, 350, 150, 45, 300, 195, 25, 110, 275, 325];
export const tint = (color: number) => `oklch(0.53 0.165 ${HUES[color % HUES.length]})`;

export interface Cursor { spot: Spot | null; touch: boolean; at: number }
/** Lo que se sabe de los demás. Los cursores van aparte: cambian 20 veces por segundo y no tienen por qué repintar el panel. */
let people: readonly LivePeer[] = [];
export const cursors = new Map<string, Cursor>();
const listeners = new Set<() => void>();
const tell = (next: readonly LivePeer[]) => { people = next; for (const l of listeners) l(); };
const NOBODY: readonly LivePeer[] = [];

/** Las demás pestañas abiertas en el panel, también las propias en otro equipo. */
export const useOthers = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => people, () => NOBODY);
/** Una vez cada persona, aunque tenga varias pestañas; primero la que está mirando. Sin uno mismo. */
export const byPerson = (list: readonly LivePeer[], me?: string) => [...new Map(list.filter((p) => p.id !== me).toSorted((a, b) => Number(b.away) - Number(a.away)).map((p) => [p.id, p])).values()].toSorted((a, b) => a.name.localeCompare(b.name, 'es'));
export function useThere(path: string, me?: string) { const others = useOthers(); return useMemo(() => byPerson(others.filter((p) => p.path === path && !p.away), me), [others, path, me]); }

/** Los productos que otra persona tiene abiertos ahora. */
export function useTaken(me?: string) { const others = useOthers(); return useMemo(() => new Set(others.filter((p) => p.id !== me && !p.away).map((p) => p.path.split('/panel/productos/')[1] ?? '')), [others, me]); }

const CURSOR_MS = 50, LOOK_MS = 700, LISTS_MS = 3_000, SLOWEST_MS = 20_000;
/** La sesión de esta pestaña terminó. */
const SESSION_OVER = 4401;

function connect(client: QueryClient) {
  let socket: WebSocket | undefined, tries = 0, sent = '', stopped = false, retry: ReturnType<typeof setTimeout>, refresh: ReturnType<typeof setTimeout> | undefined;
  const say = (message: LiveInput) => { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message)); };
  /**
   * Alguien guardó algo. Si es el producto que se tiene abierto, se trae ya; las listas y los totales se vuelven a pedir como mucho
   * cada 3 segundos, por más que otros guarden: con un equipo entero trabajando, cada cambio no puede costar una pantalla completa a cada uno.
   */
  const again = (path = '') => {
    const id = /[0-9a-f-]{36}/.exec(path)?.[0];
    void client.invalidateQueries({ queryKey: id ? ['product', id] : ['product'] });
    refresh ??= setTimeout(() => { refresh = undefined; void client.invalidateQueries({ predicate: ({ queryKey: [what] }) => what !== 'me' && what !== 'product' }); }, path ? LISTS_MS : 0);
  };

  const here = () => {
    const active = document.activeElement, field = active?.matches('input:not([type=file]), textarea, [contenteditable=true]') ? pieceOf(active)?.name || null : null;
    const message = { t: 'here' as const, path: location.pathname.slice(0, 200), title: (root()?.querySelector('h1')?.textContent ?? '').trim().slice(0, 120), field, away: document.hidden };
    const text = JSON.stringify(message);
    if (text !== sent && socket?.readyState === WebSocket.OPEN) { sent = text; say(message); }
  };

  const open = () => {
    socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/admin/live`);
    socket.onmessage = ({ data }) => {
      const m = JSON.parse(data as string) as LiveOutput;
      if (m.t === 'hello') { tab.conn = m.conn; sent = ''; here(); if (tries) again(); tries = 0; }
      else if (m.t === 'people') { const next = m.people.filter((p) => p.conn !== tab.conn); for (const conn of cursors.keys()) if (!next.some((p) => p.conn === conn)) cursors.delete(conn); tell(next); }
      else if (m.t === 'move') cursors.set(m.conn, { spot: m.spot, touch: m.touch, at: performance.now() });
      else if (m.t === 'said') void client.invalidateQueries({ queryKey: ['assistant-talk'] });
      else if (m.t === 'support') {
        void client.invalidateQueries({ queryKey: ['support'] });
        void client.invalidateQueries({ queryKey: ['dashboard'] });
      }
      else again(m.path);
    };
    socket.onclose = ({ code }) => {
      // Esta ya se había cerrado a propósito: puede haber otra en su lugar, y lo que hay es de ella
      if (stopped) return;
      tab.conn = ''; cursors.clear(); tell([]);
      tries++;
      // Al cambiar uno su código, la respuesta con la sesión nueva viene detrás de este aviso: se le da tiempo
      if (code === SESSION_OVER) setTimeout(() => void client.invalidateQueries({ queryKey: ['me'] }), 2_000);
      retry = setTimeout(open, code === SESSION_OVER ? 2_500 : Math.min(SLOWEST_MS, 500 * 2 ** tries) * (0.5 + Math.random() / 2));
    };
  };

  // ---- El cursor ----
  let x = 0, y = 0, inside = false, waiting: ReturnType<typeof setTimeout> | undefined, last = '';
  const send = (spot: Spot | null, touch = false) => {
    const text = JSON.stringify(spot);
    if (text === last && !touch) return;
    last = text;
    if (people.some((p) => p.path === location.pathname && !p.away)) say({ t: 'move', spot, touch });
  };
  const track = () => { waiting ??= setTimeout(() => { waiting = undefined; send(inside ? spotAt(document.elementFromPoint(x, y), x, y) : null); }, CURSOR_MS); };
  const move = (e: PointerEvent) => { if (e.pointerType === 'touch') return; x = e.clientX; y = e.clientY; inside = true; track(); };
  const leave = () => { inside = false; track(); };
  // Con el dedo no hay cursor: se muestra dónde tocó
  const down = (e: PointerEvent) => { if (e.pointerType === 'touch') { const spot = spotAt(e.target as Element, e.clientX, e.clientY); if (spot) send(spot, true); } };
  const scroll = () => { if (inside) track(); };
  const soon = () => { setTimeout(here); };

  const passive = { passive: true, capture: true };
  window.addEventListener('pointermove', move, passive); window.addEventListener('pointerdown', down, passive); window.addEventListener('scroll', scroll, passive);
  document.documentElement.addEventListener('pointerleave', leave);
  document.addEventListener('focusin', soon); document.addEventListener('focusout', soon); document.addEventListener('visibilitychange', here);
  const look = setInterval(here, LOOK_MS);
  open();
  return { here, stop() {
    stopped = true; clearTimeout(retry); clearTimeout(refresh); clearTimeout(waiting); clearInterval(look);
    window.removeEventListener('pointermove', move, passive); window.removeEventListener('pointerdown', down, passive); window.removeEventListener('scroll', scroll, passive);
    document.documentElement.removeEventListener('pointerleave', leave);
    document.removeEventListener('focusin', soon); document.removeEventListener('focusout', soon); document.removeEventListener('visibilitychange', here);
    socket?.close(); tab.conn = ''; cursors.clear(); tell([]);
  } };
}

/** Mientras el panel está abierto: cuenta dónde se está y se entera de los demás. Si no hay conexión, el panel sigue igual que siempre. */
export function useTogether(on: boolean) {
  const client = useQueryClient(), pathname = usePathname();
  const line = useMemo<{ now?: ReturnType<typeof connect> }>(() => ({}), []);
  useEffect(() => { if (!on) return; const now = line.now = connect(client); return () => { line.now = undefined; now.stop(); }; }, [on, client, line]);
  useEffect(() => { line.now?.here(); }, [pathname, line]);
}
