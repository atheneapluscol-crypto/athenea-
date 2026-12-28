'use client';
import type { LivePeer } from '@athenea/contracts';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { sentenceCase } from '@/lib/copy';
import { find, pointOf } from '@/lib/spot';
import { byPerson, cursors, tint, useOthers } from '@/lib/together';
import { initials } from './avatar';
import { cx } from './ui';

export const Face = ({ peer, className = 'size-7 text-xs' }: { peer: Pick<LivePeer, 'name' | 'photo' | 'color'>; className?: string }) => (
  <span aria-hidden style={{ background: tint(peer.color) }} className={cx('grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold text-white', className)}>
    {peer.photo ? <img src={`/api${peer.photo}`} alt="" className="size-full object-cover" /> : initials(peer.name)}
  </span>
);
export const first = (name: string) => name.trim().split(/\s+/)[0]!;

/** Caras juntas, para decir quién tiene abierto algo. */
export function Faces({ people, size = 'size-6 text-[0.625rem]', most = 3 }: { people: LivePeer[]; size?: string; most?: number }) {
  if (!people.length) return null;
  const names = people.map((p) => first(p.name)).join(', ');
  return (
    <span title={`${names} ${people.length > 1 ? 'están' : 'está'} aquí`} className="flex items-center -space-x-0.5">
      <span className="sr-only">{names} {people.length > 1 ? 'están' : 'está'} aquí</span>
      {people.slice(0, most).map((p) => <Face key={p.id} peer={p} className={cx(size, 'border-2 border-sheet')} />)}
      {people.length > most ? <span className="tnum pl-2 text-xs text-muted">+{people.length - most}</span> : null}
    </span>
  );
}

const PLACES: [string, string][] = [['/panel/productos/nuevo', 'Creando un producto'], ['/panel/productos/', 'En el producto']];
const where = ({ path, title, away }: LivePeer) => {
  if (away) return 'Dejó el panel abierto';
  const place = PLACES.find(([start]) => path.startsWith(start));
  return place ? place[0].endsWith('/') ? `Con ${sentenceCase(title) || 'un producto'}` : place[1] : `En ${title || 'el panel'}`;
};

/** Quién más está en el panel. Si no hay nadie, no se ve. Al tocar a alguien se va a donde está. */
export function Present({ me, align = 'left' }: { me: string; align?: 'left' | 'right' }) {
  const others = useOthers(), people = useMemo(() => byPerson(others, me), [others, me]);
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', out); document.addEventListener('keydown', out);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', out); };
  }, [open]);
  if (!people.length) return null;
  const label = people.length === 1 ? `${people[0]!.name} está en el panel` : `${people.length} personas más en el panel`;
  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen(!open)} className="flex items-center -space-x-1 rounded-full p-1 transition-colors duration-150 hover:bg-ink/5 pointer-coarse:p-2">
        {people.slice(0, people.length > 3 ? 2 : 3).map((p) => <Face key={p.id} peer={p} className={cx('size-7 border-2 border-canvas text-[0.6875rem] transition-opacity duration-150', p.away && 'opacity-45')} />)}
        {people.length > 3 ? <span className="tnum grid size-7 place-items-center rounded-full border-2 border-canvas bg-line-strong text-[0.6875rem] font-semibold text-ink">+{people.length - 2}</span> : null}
      </button>
      {open ? (
        <ul className={cx('absolute top-full z-50 mt-1.5 max-h-80 w-72 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-line bg-sheet p-1.5 shadow-float', align === 'right' ? 'right-0' : 'left-0')}>
          {people.map((p) => (
            <li key={p.id}>
              <Link href={p.path} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg p-2 -outline-offset-2 transition-colors duration-150 hover:bg-canvas">
                <Face peer={p} className={cx('size-8 text-xs', p.away && 'opacity-45')} />
                <span className="min-w-0"><span className="block truncate font-medium text-ink">{p.name}</span><span className="block truncate text-xs text-muted">{where(p)}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Quieto este tiempo, el cursor se aparta. Un toque se borra antes. */
const IDLE_MS = 12_000, TOUCH_MS = 1_600;

/** Los cursores de los demás y el campo donde escribe cada uno, encima de esta misma pantalla. No estorba: los clics lo atraviesan. */
export function Cursors() {
  const pathname = usePathname(), others = useOthers();
  const here = useMemo(() => others.filter((p) => p.path === pathname && !p.away), [others, pathname]);
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!here.length) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    /** `dx`, `dy`: lo que falta para llegar. Al bajar la página, el cursor va pegado a lo que señala. */
    const seen = new Map<string, { at: number; piece: string; el: Element | null; x: number; y: number; dx: number; dy: number }>();
    const fields = new Map<string, Element | null>();
    const put = (el: HTMLElement, style: Partial<Record<'transform' | 'opacity' | 'width' | 'height', string>>) => { for (const [k, v] of Object.entries(style)) if (el.style[k as 'transform'] !== v) el.style[k as 'transform'] = v; };
    let frame = 0, before = performance.now();
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const step = calm ? 0 : Math.exp(-(now - before) / 45); before = now;
      for (const p of here) {
        const arrow = layer.current?.querySelector<HTMLElement>(`[data-cursor="${p.conn}"]`), frameEl = layer.current?.querySelector<HTMLElement>(`[data-field="${p.conn}"]`);
        const c = cursors.get(p.conn);
        if (arrow) {
          let s = seen.get(p.conn);
          if (c?.spot && (!s || s.piece !== c.spot.at || !s.el?.isConnected)) { const el = find(c.spot.at); s = { x: s?.x ?? NaN, y: s?.y ?? NaN, dx: s?.dx ?? 0, dy: s?.dy ?? 0, at: s?.at ?? 0, piece: c.spot.at, el }; seen.set(p.conn, s); }
          const to = c?.spot && s?.el ? pointOf(c.spot, s.el) : null, still = c ? now - c.at : Infinity;
          if (to && s && c) {
            if (s.at !== c.at) { s.dx = Number.isNaN(s.x) || c.touch ? 0 : s.x - to.x; s.dy = Number.isNaN(s.y) || c.touch ? 0 : s.y - to.y; s.at = c.at; }
            s.dx *= step; s.dy *= step; s.x = to.x + s.dx; s.y = to.y + s.dy;
            put(arrow, { transform: `translate3d(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px,0)`, opacity: still < (c.touch ? TOUCH_MS : IDLE_MS) ? '1' : '0' });
            arrow.dataset.touch = String(c.touch);
          } else put(arrow, { opacity: '0' });
        }
        if (frameEl && p.field) {
          let el = fields.get(p.conn);
          if (!el?.isConnected) { el = find(p.field); fields.set(p.conn, el); }
          const b = el && el.id !== 'contenido' ? el.getBoundingClientRect() : null;
          put(frameEl, b?.width ? { transform: `translate3d(${(b.left - 4).toFixed(1)}px,${(b.top - 4).toFixed(1)}px,0)`, width: `${b.width + 8}px`, height: `${b.height + 8}px`, opacity: '1' } : { opacity: '0' });
        }
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [here]);
  if (!here.length) return null;
  return (
    <div ref={layer} aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden print:hidden">
      {here.map((p) => (
        <div key={p.conn} style={{ color: tint(p.color) }}>
          {p.field ? (
            <div data-field={p.conn} className="absolute top-0 left-0 rounded-xl border-2 border-current opacity-0 transition-opacity duration-150">
              <span className="absolute -top-2.5 right-3 rounded-full bg-current px-2 text-[0.6875rem] leading-5 font-medium whitespace-nowrap"><span className="text-white">{first(p.name)} escribe aquí</span></span>
            </div>
          ) : null}
          <div data-cursor={p.conn} className="group absolute top-0 left-0 opacity-0 transition-opacity duration-300">
            <svg width="20" height="22" viewBox="0 0 20 22" className="-translate-x-0.5 -translate-y-0.5 drop-shadow-sm group-data-[touch=true]:hidden"><path d="M2 1.5v16.2l4.4-4.1h7.2z" fill="currentColor" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /></svg>
            <span className="absolute top-0 left-0 hidden size-9 -translate-1/2 rounded-full border-2 border-current bg-current/20 group-data-[touch=true]:block" />
            <span className="absolute top-4.5 left-3.5 rounded-full bg-current px-2 text-[0.6875rem] leading-5 font-medium whitespace-nowrap shadow-button"><span className="text-white">{first(p.name)}</span></span>
          </div>
        </div>
      ))}
    </div>
  );
}
