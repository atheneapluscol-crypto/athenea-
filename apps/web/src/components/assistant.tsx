'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSupply, useTalk } from '@/lib/assistant';
import { count, plural } from '@/lib/format';
import { fly } from '@/lib/fly';
import { Owl } from './owl';

const load = () => import('./assistant-panel').then((m) => m.default);
const AWAY = { over: false, down: false }, SEEN = 'athenea-asistente';
/** Lo último de la conversación que ya se vio en este equipo. */
const seenAt = () => { try { return localStorage.getItem(SEEN) ?? ''; } catch { return ''; } };

/** El asistente, en todas las pantallas del panel: trabaja en su portátil, mira a quien se acerca y al tocarlo abre el chat. Lo de adentro se trae la primera vez, y la conversación sigue ahí al cerrarlo. */
export function Assistant() {
  const { data } = useSupply(), [open, setOpen] = useState(false), [Panel, setPanel] = useState<Awaited<ReturnType<typeof load>>>(), [near, setNear] = useState(AWAY), [from, setFrom] = useState<DOMRect>();
  const button = useRef<HTMLButtonElement>(null), bird = useRef<HTMLSpanElement>(null), was = useRef(false), left = useRef<DOMRect>(undefined);
  useEffect(() => { if (was.current && !open) { button.current!.focus({ preventScroll: true }); fly(bird.current!, left.current); } was.current = open; }, [open]);
  const close = useCallback(() => { left.current = document.querySelector('[data-nest]')?.getBoundingClientRect(); setOpen(false); }, []);
  const pending = data?.pending ?? 0;
  const last = useTalk(!!data?.talks).data?.at(-1), [seen, setSeen] = useState(''), id = last?.id;
  useEffect(() => { setSeen(seenAt()); }, []);
  useEffect(() => { if (!open || !id) return; setSeen(id); try { localStorage.setItem(SEEN, id); } catch { /* Sin memoria del navegador, lo vuelve a avisar */ } }, [open, id]);
  const news = !!last && last.who !== 'me' && !last.working && last.id !== seen, tip = news ? (last.file ? 'Ya está tu hoja' : 'Ya te contesté') : '';
  // El búho no se quita hasta que el chat está listo para recibirlo
  const show = async () => { const ready = await load(); setFrom(button.current!.getBoundingClientRect()); setNear(AWAY); setPanel(() => ready); setOpen(true); };
  return (
    <>
      {/* Donde hay una barra de guardar abajo, sube para no taparla */}
      <button ref={button} type="button" hidden={open} aria-haspopup="dialog" aria-label={[tip ? `Asistente: ${tip.toLowerCase()}` : 'Asistente', pending ? `${plural(pending, 'cambio', 'cambios')} por aprobar` : ''].filter(Boolean).join(tip ? ', ' : ': ')} onClick={() => void show()} onFocus={() => void load()}
        onPointerEnter={(e) => { void load(); if (e.pointerType === 'mouse') setNear({ over: true, down: false }); }} onPointerLeave={() => setNear(AWAY)} onPointerDown={() => setNear((n) => ({ ...n, down: true }))} onPointerUp={() => setNear((n) => ({ ...n, down: false }))} onPointerCancel={() => setNear(AWAY)}
        className="group fixed right-3 bottom-3 z-30 size-18 rounded-3xl transition-[bottom] duration-200 hidden:hidden sm:right-5 sm:bottom-4 sm:size-22 print:hidden [:root:has(main_.sticky.bottom-0)_&]:bottom-20 [:root:has(main_[data-support-page])_&]:hidden">
        <span ref={bird} className="block size-full">{open ? null : <Owl mood="works" near={near} className="size-full" />}</span>
        {pending ? <span aria-hidden className="tnum absolute top-0 -right-1 min-w-5.5 rounded-full border-2 border-sheet bg-ink px-1.5 text-center text-xs leading-4.5 font-semibold text-sheet">{pending > 999 ? `${count(Math.floor(pending / 1000))} mil` : pending}</span> : null}
        <span aria-hidden className="pointer-events-none absolute right-full bottom-7 mr-3 w-max origin-right scale-95 rounded-2xl rounded-br-md bg-sheet px-3.5 py-2 text-ink opacity-0 shadow-float transition-[opacity,transform] duration-200 ease-out group-hover:scale-100 group-hover:opacity-100 group-focus-visible:scale-100 group-focus-visible:opacity-100 pointer-coarse:hidden data-news:scale-100 data-news:opacity-100 data-news:pointer-coarse:block" data-news={tip || undefined}>{tip || (pending ? `Encontré ${plural(pending, 'cambio', 'cambios')} en Dropi` : 'Todo está al día')}</span>
      </button>
      {Panel ? <Panel open={open} from={from} fresh={news || !!last?.working} onClose={close} /> : null}
    </>
  );
}
