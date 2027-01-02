import type { Channel } from '@athenea/contracts';

export const APPS = { telegram: 'Telegram', discord: 'Discord' } as const;

/** Los canales que ya tienen enlace, con su nombre si hay varios de la misma app, y las apps que todavía no tienen ninguno, una vez cada una. */
export function sortOut(all: Channel[]) {
  // Mientras se publica, la API puede ir una versión atrás y nombrar una app que aquí ya no está
  const channels = all.filter((c) => c.app in APPS);
  const open = channels.flatMap((c) => (c.url ? [{ app: c.app, url: c.url, name: c.name }] : []));
  return {
    open: open.map(({ app, url, name }) => ({ app, url, label: open.filter((o) => o.app === app).length > 1 ? `${APPS[app]}: ${name}` : APPS[app] })),
    soon: [...new Set(channels.map((c) => c.app))].filter((app) => !open.some((o) => o.app === app)),
  };
}
