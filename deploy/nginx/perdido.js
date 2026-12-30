// Quién está pidiendo páginas que no existen, una tras otra. Se cuentan por ventanas fijas: un enlace viejo de vez en cuando nunca suma
const MOST = 100, WINDOW_MS = 10000;
const key = (r) => `${r.remoteAddress}|${Math.floor(Date.now() / WINDOW_MS)}`;

/** Suma la respuesta que ya va de salida, si fue un "no existe". */
function count(r) { if (r.status === 404) ngx.shared.perdidos.incr(key(r), 1, 0); }
const lost = (r) => ((ngx.shared.perdidos.get(key(r)) || 0) >= MOST ? '1' : '');

export default { count, lost };
