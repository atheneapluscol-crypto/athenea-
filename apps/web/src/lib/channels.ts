import type { Channel } from '@athenea/contracts';

export const APPS = { whatsapp: 'WhatsApp', telegram: 'Telegram', discord: 'Discord' } as const;
type App = keyof typeof APPS;

export const GREETING = 'Hola ATHENEA+, quiero información para vender.';
const PHONE = (digits: string) => digits.replace(/^57(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3').replace(/^(\d+)$/, '+$1');
const TELEGRAM = /^https:\/\/t\.me\/(?:([a-z]\w{3,})|\+(\d{7,15}))$/i;

/** Anunciada, pero sin enlace todavía: se muestra y no lleva a ninguna parte. */
export const isSoon = (channel: Channel) => channel.app !== 'whatsapp' && channel.url === null;

/** Si la app abre el chat con el mensaje ya escrito. Discord no puede, ni una invitación a un grupo de Telegram: ahí se copia y se pega. */
export const carries = (channel: Channel) => channel.app === 'whatsapp' || (channel.app === 'telegram' && channel.url !== null && TELEGRAM.test(channel.url));

export function channelUrl(channel: Channel, message = GREETING): string {
  if (channel.app === 'whatsapp') return `https://wa.me/${channel.phone}?text=${encodeURIComponent(message)}`;
  return carries(channel) ? `${channel.url}?text=${encodeURIComponent(message)}` : channel.url ?? '#contacto';
}

/** Cómo se reconoce la línea: el número, el usuario o el enlace corto. Una invitación con letras al azar no dice nada. */
export function handle(channel: Channel): string {
  if (channel.app === 'whatsapp') return PHONE(channel.phone);
  if (channel.url === null) return 'Muy pronto';
  if (channel.app === 'discord') return channel.url.startsWith('https://discord.gg/') ? channel.url.slice('https://'.length) : '';
  const [, user, phone] = TELEGRAM.exec(channel.url) ?? [];
  return user ? `@${user}` : phone ? PHONE(phone) : '';
}

/** Las líneas juntas por app, en el orden en que aparece cada una. */
export function byApp(channels: Channel[]): { app: App; name: string; channels: Channel[] }[] {
  const apps = [...new Set(channels.map((c) => c.app))];
  return apps.map((app) => ({ app, name: APPS[app], channels: channels.filter((c) => c.app === app) }));
}

/** "WhatsApp, Telegram o Discord": por donde ya se puede escribir. */
export const appNames = (channels: Channel[]) => new Intl.ListFormat('es', { type: 'disjunction' }).format(byApp(channels.filter((c) => !isSoon(c))).map((g) => g.name));
