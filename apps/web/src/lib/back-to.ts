const HERE = 'http://aqui';
/** A dónde se vuelve después de entrar. Solo rutas del panel, leídas como las lee el navegador: un enlace manipulado no puede llevar a otro sitio. */
export function backTo(asked: unknown): string {
  const url = typeof asked === 'string' ? URL.parse(asked, HERE) : null;
  return url?.origin === HERE && /^\/panel(\/|$)/.test(url.pathname) ? url.pathname + url.search + url.hash : '/panel';
}
