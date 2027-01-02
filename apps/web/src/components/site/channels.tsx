'use client';
import type { Channel } from '@athenea/contracts';
import { IconMessageCircle } from '@tabler/icons-react';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { SupportChat, type ChatRequest, type PendingOrder } from './support-chat';

type Message = string | (() => Promise<string | PendingOrder>);

interface SupportContextValue {
  channels: Channel[];
  ask: (anchor: HTMLElement | null, message?: Message) => void;
  openChat: (request?: ChatRequest) => void;
}

const Context = createContext<SupportContextValue>({
  channels: [],
  ask: () => {},
  openChat: () => {},
});

export const useChannels = () => useContext(Context);

/**
 * Canal único de soporte integrado en la página: reemplaza el menú de WhatsApp/Telegram/Discord.
 * Mantiene el nombre `ChannelsProvider` y `Contact` para no romper las rutas existentes del sitio.
 */
export function ChannelsProvider({ channels, children }: { channels: Channel[]; children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [request, setRequest] = useState<ChatRequest>();
  const onPage = pathname === '/soporte';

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

  const value = useMemo(() => ({ channels, ask, openChat }), [channels, ask, openChat]);

  return (
    <Context value={value}>
      {children}
      <SupportChat
        open={open && !onPage}
        request={request}
        onConsumed={() => setRequest(undefined)}
        onClose={() => setOpen(false)}
      />
    </Context>
  );
}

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
