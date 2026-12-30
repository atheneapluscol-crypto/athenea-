'use client';
import type { Channel } from '@athenea/contracts';
import { IconChevronDown, IconCopy, IconMessageCircle, IconX } from '@tabler/icons-react';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { APPS, byApp, carries, channelUrl, handle, isSoon } from '@/lib/channels';
import { hide, isShown, leaving, onlyCloses, show } from '@/lib/sheet';
import { APP_ICONS } from './app-icons';
import { siteButton } from './parts';

/** Lo que se va a escribir. Una función, si hay que prepararlo al elegir la línea; si falla, ella misma lo cuenta y el menú se cierra. */
type Message = string | (() => Promise<string>);
interface Asked { anchor: HTMLElement; message?: Message; /** La línea elegida, cuando el mensaje toca pegarlo. */ paste?: Channel }

const Context = createContext<{ channels: Channel[]; ask: (anchor: HTMLElement, message?: Message) => void }>({ channels: [], ask: () => {} });
export const useChannels = () => useContext(Context);

const GAP = 8, EDGE = 12;
const LINE = 'flex min-h-11 flex-wrap items-center justify-between gap-x-4 rounded-[0.625rem] py-2 pr-3 pl-10.5 leading-snug max-sm:min-h-12';
const isWide = () => matchMedia('(width >= 40rem)').matches;

/**
 * Por dónde escribirnos. Un solo menú para toda la página: en computador sale junto al botón que lo pidió; en celular,
 * desde abajo. Son enlaces: con el mensaje ya escrito donde la app lo permite, y para copiar y pegar donde no.
 */
export function ChannelsProvider({ channels, children }: { channels: Channel[]; children: ReactNode }) {
  const [asked, setAsked] = useState<Asked>();
  const [busy, setBusy] = useState<Channel>();
  const dialog = useRef<HTMLDialogElement>(null);
  const [byHand, setByHand] = useState(false);
  /** Lo último que se pidió: lo que se estaba preparando para otra cosa ya no abre nada. */
  const latest = useRef(asked);
  useEffect(() => { latest.current = asked; setByHand(false); }, [asked]);
  const close = () => hide(dialog.current!);
  useEffect(() => onlyCloses(dialog.current!), []);

  const ask = useCallback((anchor: HTMLElement, message?: Message) => {
    const [only] = channels;
    // Con una sola línea no hay nada que elegir
    if (channels.length === 1 && only && carries(only) && typeof message === 'function') { message().then((text) => window.location.assign(channelUrl(only, text)), () => undefined); return; }
    setAsked({ anchor, message });
  }, [channels]);

  useLayoutEffect(() => {
    const box = dialog.current;
    if (!asked || !box) return;
    show(box);
    const place = () => {
      box.removeAttribute('style');
      if (!isWide()) return;
      const at = asked.anchor.getBoundingClientRect(), { offsetWidth: width, offsetHeight: height } = box;
      const below = innerHeight - at.bottom - GAP - EDGE, above = at.top - GAP - EDGE, up = height > below && above > below;
      const page = document.documentElement.clientWidth;
      // Se alinea con el borde del botón que da hacia afuera, para crecer hacia el centro
      const left = Math.min(at.left + at.right > page ? at.right - width : at.left, page - width - EDGE);
      Object.assign(box.style, { left: `${Math.max(EDGE, left)}px`, maxHeight: `${up ? above : below}px`, ...(up ? { bottom: `${innerHeight - at.top + GAP}px` } : { top: `${at.bottom + GAP}px` }) });
      box.dataset.up = String(up);
    };
    place();
    const from = scrollY, moved = () => { if (isWide() && Math.abs(scrollY - from) > 40) hide(box); };
    addEventListener('resize', place);
    addEventListener('scroll', moved, { passive: true });
    return () => { removeEventListener('resize', place); removeEventListener('scroll', moved); };
  }, [asked]);

  const message = asked?.message;
  async function pick(e: MouseEvent, channel: Channel) {
    if (typeof message !== 'function') {
      if (message && !carries(channel)) { e.preventDefault(); setAsked({ ...asked!, paste: channel }); } else close();
      return;
    }
    e.preventDefault();
    if (busy) return;
    setBusy(channel);
    const text = await message().catch(() => null);
    setBusy(undefined);
    // Si cerró el menú mientras se preparaba, o pidió otra cosa, ya no quiere salir de la página
    if (!isShown(dialog.current!) || latest.current !== asked) return;
    if (text !== null && !carries(channel)) { setAsked({ ...asked!, message: text, paste: channel }); return; }
    close();
    if (text !== null) window.location.assign(channelUrl(channel, text));
  }
  async function copyAndOpen(channel: Channel, text: string) {
    // Llegar al chat sin el mensaje no sirve: si el navegador no deja copiarlo, se dice, y el segundo toque sí abre
    const copied = byHand || await navigator.clipboard?.writeText(text).then(() => true, () => false);
    if (!isShown(dialog.current!) || latest.current !== asked) return;
    if (!copied) { setByHand(true); return; }
    close();
    const tab = window.open(channelUrl(channel), '_blank');
    if (tab) tab.opener = null; else window.location.assign(channelUrl(channel));
  }
  const keys = (e: KeyboardEvent) => {
    const links = [...dialog.current!.querySelectorAll<HTMLElement>('li a')], at = links.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: (at + 1) % links.length, ArrowUp: (at - 1 + links.length) % links.length, Home: 0, End: links.length - 1 }[e.key];
    if (to === undefined || !links.length) return;
    e.preventDefault(); links[to]!.focus();
  };

  const paste = asked?.paste, PasteIcon = paste && APP_ICONS[paste.app];
  return (
    <Context value={useMemo(() => ({ channels, ask }), [channels, ask])}>
      {children}
      <dialog ref={dialog} popover="auto" onBlur={leaving} aria-label={paste ? `Escribir por ${APPS[paste.app]}` : 'Por dónde escribirnos'} onClick={(e) => { if (e.target === e.currentTarget) close(); }} onKeyDown={keys} className="channels bg-white text-text">
        <div className="p-2 max-sm:px-3 max-sm:pt-4 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className={`flex items-center justify-between gap-4 pb-2 pl-3 ${paste ? 'pt-1' : 'sm:hidden'}`}>
            <p className="font-display text-item text-ink">{paste ? 'Tu mensaje está listo' : '¿Por dónde nos escribes?'}</p>
            <button type="button" onClick={close} aria-label="Cerrar" className="grid size-11 shrink-0 place-items-center rounded-full text-ink hover:bg-ice"><IconX size={24} aria-hidden /></button>
          </div>
          {paste && PasteIcon && typeof message === 'string' ? (
            <div className="px-3 pb-3">
              <p role="status">{byHand ? 'Tu navegador no dejó copiarlo. Mantén presionado el mensaje para copiarlo, y luego abre el chat.' : `${APPS[paste.app]} no deja abrir el chat con el mensaje escrito. Cópialo y pégalo allá.`}</p>
              <p className="mt-4 max-h-44 overflow-y-auto rounded-xl bg-ice px-4 py-3 whitespace-pre-line text-ink select-all [overflow-wrap:anywhere]">{message.replaceAll('$ ', '$\u00a0')}</p>
              <button type="button" autoFocus onClick={() => void copyAndOpen(paste, message)} className={siteButton('ink', 'mt-4 w-full')}>{byHand ? null : <IconCopy size={20} aria-hidden />}{byHand ? 'Abrir' : 'Copiar y abrir'} {APPS[paste.app]}</button>
              <button type="button" onClick={() => setAsked({ ...asked, paste: undefined })} className="mt-1 h-11 w-full rounded-full font-medium text-ink hover:underline">Elegir otra línea</button>
            </div>
          ) : byApp(channels).map((group) => {
            const Icon = APP_ICONS[group.app];
            return (
              <section key={group.app} aria-label={group.name} className="border-line not-first-of-type:mt-1.5 not-first-of-type:border-t not-first-of-type:pt-1.5">
                <h2 className="flex h-9 items-center gap-2.5 px-3 font-medium text-ink"><Icon size={20} aria-hidden className="text-brand" />{group.name}</h2>
                <ul>{group.channels.map((channel, i) => (
                  <li key={i}>{isSoon(channel) ? <p className={`${LINE} text-muted`}><span>{channel.name}</span><span className="text-sm">{handle(channel)}</span></p> : (
                    <a href={channelUrl(channel, typeof message === 'string' ? message : undefined)} target="_blank" rel="noopener" aria-busy={busy === channel} onClick={(e) => void pick(e, channel)} className={`${LINE} text-ink transition-colors duration-100 outline-none hover:bg-ice focus-visible:bg-ice`}>
                      <span>{channel.name}</span><span className="tnum max-w-full truncate text-sm text-muted">{busy === channel ? 'Abriendo…' : handle(channel)}</span>
                    </a>
                  )}</li>
                ))}</ul>
              </section>
            );
          })}
        </div>
      </dialog>
    </Context>
  );
}

/**
 * Todo botón de "escríbenos". Con una sola línea va directo a ella; con varias, abre el menú.
 * Mientras la página no termina de cargar, lleva al pie, donde están todas las líneas a la vista. `bare`: sin iconos.
 */
export function Contact({ message, bare = false, className, children }: { message?: string; bare?: boolean; className?: string; children: ReactNode }) {
  const { channels, ask } = useChannels(), [only] = channels;
  if (only && channels.length === 1 && (!message || carries(only))) {
    const Icon = APP_ICONS[only.app];
    return <a href={channelUrl(only, message)} target="_blank" rel="noopener" className={className}>{bare ? null : <Icon size={20} aria-hidden />}{children}</a>;
  }
  return (
    <a
      href="#contacto" role="button" aria-haspopup="dialog" className={className}
      onClick={(e) => { e.preventDefault(); ask(e.currentTarget, message); }}
      onKeyDown={(e) => { if (e.key === ' ') { e.preventDefault(); ask(e.currentTarget, message); } }}
    >
      {bare ? children : <><IconMessageCircle size={20} aria-hidden />{children}<IconChevronDown size={20} aria-hidden className="-mr-1" /></>}
    </a>
  );
}
