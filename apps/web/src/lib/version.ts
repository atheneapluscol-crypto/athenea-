export interface Click { href: string; target: string; download: boolean; button: number; modified: boolean }

/** A qué dirección lleva un clic, si cambia de página dentro del sitio en esta misma pestaña. null si no. */
export function pageChange(click: Click, here: string): string | null {
  if (click.button !== 0 || click.modified || click.download || (click.target && click.target !== '_self')) return null;
  const to = new URL(click.href, here), from = new URL(here);
  if (to.origin !== from.origin || (to.pathname === from.pathname && to.search === from.search)) return null;
  return to.href;
}
