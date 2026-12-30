const LIMIT = 30, MINUTE = 60_000;
let since = 0, count = 0;

/** Los fallos que ocurren en el navegador no dejan rastro en el servidor. Aquí se anotan, con un tope por minuto. */
export async function POST(request: Request) {
  if (request.headers.get('sec-fetch-site') !== 'same-origin' || !(Number(request.headers.get('content-length') ?? NaN) <= 8000)) return new Response(null, { status: 404 });
  const now = Date.now();
  if (now - since > MINUTE) { since = now; count = 0; }
  if (++count <= LIMIT) {
    const { path, message, digest, stack } = await request.json().catch(() => null) ?? {};
    if (typeof message === 'string') console.error('Fallo en el navegador', JSON.stringify({ path, message, digest, stack }).slice(0, 2500));
  }
  return new Response(null, { status: 204 });
}
