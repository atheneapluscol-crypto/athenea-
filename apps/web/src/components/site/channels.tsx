'use client';
import { IconMessageCircle } from '@tabler/icons-react';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { hasChat } from '@/lib/support';
import { SupportChat, type ChatRequest, type PendingOrder } from './support-chat';

type Message = string | (() => Promise<string | PendingOrder>);

interface SupportContextValue {
  ask: (anchor: HTMLElement | null, message?: Message) => void;
  openChat: (request?: ChatRequest) => void;
  /** Le contestaron y no lo ha visto. */
  answered: boolean;
}

const Context = createContext<SupportContextValue>({
  ask: () => {},
  openChat: () => {},
  answered: false,
});
const LOOK_MS = 60_000;

export const useChannels = () => useContext(Context);

/**
 * Canal único de soporte integrado en la página: reemplaza el menú de WhatsApp/Telegram/Discord.
 * Mantiene el nombre `ChannelsProvider` y `Contact` para no romper las rutas existentes del sitio.
 */
export function ChannelsProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [request, setRequest] = useState<ChatRequest>();
  const onPage = pathname === '/soporte';

  const [answered, setAnswered] = useState(false);
  const watching = open || onPage;
  useEffect(() => {
    if (watching) { setAnswered(false); return; }
    let gone = false;
    const look = () => { if (!document.hidden && hasChat()) api<{ unread: number }>('/support/unread').then(({ unread }) => { if (!gone) setAnswered(unread > 0); }, () => undefined); };
    look();
    const timer = setInterval(look, LOOK_MS);
    document.addEventListener('visibilitychange', look);
    return () => { gone = true; clearInterval(timer); document.removeEventListener('visibilitychange', look); };
  }, [watching]);

  const openChat = useCallback((next?: ChatRequest) => {
    setRequest(next);
    setOpen(true);
  }, []);

  const ask = useCallback((_anchor: HTMLElement | null, message?: Message) => {
    if (typeof message === 'function') {
      message()
        .then((result) => {
          if (typeof result === 'string') openChat({ message: result });
          else openChat({ pendingOrder: result });
        })
        .catch(() => undefined);
      return;
    }
    openChat(message ? { message } : undefined);
  }, [openChat]);

  const value = useMemo(() => ({ ask, openChat, answered }), [ask, openChat, answered]);

  return (
    <Context value={value}>
      {children}
      {onPage ? null : <ChatButton hidden={open} answered={answered} onClick={() => openChat()} />}
      <SupportChat
        open={open && !onPage}
        request={request}
        onConsumed={() => setRequest(undefined)}
        onClose={() => setOpen(false)}
      />
    </Context>
  );
}

/** Siempre a la mano, abajo a la derecha. Con el chat abierto se esconde sin quitarse, para que al cerrarlo el teclado vuelva aquí. */
const ChatButton = ({ hidden, answered, onClick }: { hidden: boolean; answered: boolean; onClick: () => void }) => (
  <button type="button" onClick={onClick} aria-haspopup="dialog" aria-label={answered ? 'Abrir el chat: tienes una respuesta nueva' : 'Abrir el chat'}
    className={`chat-button fixed right-4 bottom-[calc(var(--tabs)+1rem)] z-20 grid size-14 place-items-center rounded-full bg-cyan text-night shadow-float hover:bg-white lg:right-6 lg:bottom-6 ${hidden ? 'invisible' : ''}`}>
    <IconMessageCircle size={24} aria-hidden />
    {answered ? <span aria-hidden className="absolute top-0.5 right-0.5 size-3.5 rounded-full bg-bad ring-2 ring-white" /> : null}
  </button>
);

/** El punto junto a «Soporte» cuando ya le contestaron. */
export const Answered = ({ className = '' }: { className?: string }) => (useChannels().answered ? <span className={`size-2.5 rounded-full ${className}`}><span className="sr-only">Tienes una respuesta nueva</span></span> : null);

/** Todo botón de soporte/contacto abre el único chat integrado de la página. */
export function Contact({ message, bare = false, className, children }: { message?: string; bare?: boolean; className?: string; children: ReactNode }) {
  const { openChat } = useChannels();
  return (
    <button
      type="button"
      className={className}
      onClick={() => openChat(message ? { message } : undefined)}
    >
      {bare ? children : <><IconMessageCircle size={20} aria-hidden />{children}</>}
    </button>
  );
}
