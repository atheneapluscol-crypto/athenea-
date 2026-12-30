/*
 * Lo que hace que la página abra como una app, también sin internet. Guarda lo que se va viendo; lo que tiene internet
 * siempre llega de internet. El panel, la API y lo que Next pide al navegar no pasan por aquí.
 * Al cambiar cómo se guarda algo, o la página sin conexión, sube el número de su caja: la anterior se borra sola.
 */
const BASE = 'base-1', PAGES = 'paginas-2', FILES = 'archivos-1', LIMIT = { [PAGES]: 60, [FILES]: 500 };
const OFFLINE = '/app/sin-conexion.html';
/** Con su nombre cambia su contenido: si ya está, es ese. Lo demás se muestra y se pregunta detrás si cambió. */
const FIXED = /^\/(_next\/static|media\/img)\//, FILE = /^\/(_next\/static|media\/img|figuras|guias|brand|app)\//, OURS = /^\/(panel|api|version|fallo|actualizar)(\/|$)/;

self.addEventListener('install', (event) => {
  // Donde se puede, el navegador ni siquiera despierta esta pieza para lo que no atiende
  const network = (pattern) => ({ condition: { urlPattern: new URLPattern({ baseURL: location.origin, ...pattern }) }, source: 'network' });
  try { event.addRoutes?.([network({ pathname: '/api/*' }), network({ pathname: '/panel*' }), network({ pathname: '/version' }), network({ pathname: '/*', search: '*_rsc=*' })])?.catch?.(() => {}); } catch { /* sin eso, igual funciona */ }
  event.waitUntil(caches.open(BASE).then((box) => box.add(new Request(OFFLINE, { cache: 'reload' }))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (![BASE, PAGES, FILES].includes(name)) await caches.delete(name);
  // La página se pide mientras esta pieza despierta: abrir no se demora por ella
  await self.registration.navigationPreload?.enable();
  await self.clients.claim();
})()));

const kept = {};
async function keep(name, request, response) {
  const box = await caches.open(name);
  await box.put(request, response);
  // Lo último guardado queda al final: sobra lo del principio. Se mira al despertar y cada tanto: entre visitas esta pieza se apaga
  kept[name] = (kept[name] ?? -1) + 1;
  if (kept[name] % 20 === 0) { const all = await box.keys(); for (const old of all.slice(0, Math.max(0, all.length - LIMIT[name]))) await box.delete(old); }
}
const saved = (name, request) => caches.match(request, { cacheName: name, ignoreVary: true });
const isPage = (response) => response.ok && !response.redirected && (response.headers.get('content-type') ?? '').startsWith('text/html');

async function page(event) {
  try {
    const response = (await event.preloadResponse) ?? (await fetch(event.request));
    if (isPage(response)) event.waitUntil(keep(PAGES, event.request.url, response.clone()));
    return response;
  } catch { return (await saved(PAGES, event.request.url)) ?? (await saved(BASE, OFFLINE)) ?? Response.error(); }
}
async function file(event, fixed) {
  const have = await saved(FILES, event.request);
  const fetched = async () => { const response = await fetch(event.request); if (response.status === 200) event.waitUntil(keep(FILES, event.request, response.clone())); return response; };
  if (have && !fixed) event.waitUntil(fetched().catch(() => {}));
  return have ?? fetched();
}
self.addEventListener('fetch', (event) => {
  const { request } = event, { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== location.origin || request.headers.has('range')) return;
  if (request.mode === 'navigate') { if (!OURS.test(pathname)) event.respondWith(page(event)); }
  else if (FILE.test(pathname)) event.respondWith(file(event, FIXED.test(pathname)));
});
// Quien la tiene instalada navega sin recargar: esas páginas se piden aparte para tenerlas sin internet
self.addEventListener('message', (event) => {
  if (Array.isArray(event.data?.keep)) event.waitUntil(Promise.all(event.data.keep.map(async (path) => {
    const url = new URL(path, location.origin);
    if (url.origin !== location.origin || OURS.test(url.pathname)) return;
    const response = await fetch(url).catch(() => null);
    if (response && isPage(response)) await keep(PAGES, url.href, response);
  })));
});
