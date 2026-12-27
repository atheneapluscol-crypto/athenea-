import { revalidateTag } from 'next/cache';

const SPACES = new Set(['catalog', 'site', 'training']);

/** La API avisa aquí cuando el dueño guarda algo: las páginas afectadas se rehacen en la siguiente visita. */
export async function POST(request: Request) {
  const key = process.env.WEB_SERVER_KEY;
  if (!key || request.headers.get('x-web-key') !== key) return new Response(null, { status: 404 });
  const space = new URL(request.url).searchParams.get('que') ?? '';
  if (!SPACES.has(space)) return new Response(null, { status: 400 });
  revalidateTag(space, { expire: 0 });
  return new Response(null, { status: 204 });
}
