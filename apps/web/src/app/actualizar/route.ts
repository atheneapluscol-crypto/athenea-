import { revalidateTag } from 'next/cache';

const KNOWN = /^(catalog|site|training)(:[a-z0-9:-]*)?$/;

/** La API avisa aquí cuando el dueño guarda algo: las páginas afectadas se rehacen en la siguiente visita. */
export async function POST(request: Request) {
  const key = process.env.WEB_SERVER_KEY;
  if (!key || request.headers.get('x-web-key') !== key) return new Response(null, { status: 404 });
  const tags: unknown = await request.json().catch(() => null);
  if (!Array.isArray(tags) || !tags.every((tag) => typeof tag === 'string' && KNOWN.test(tag))) return new Response(null, { status: 400 });
  for (const tag of tags as string[]) revalidateTag(tag, { expire: 0 });
  return new Response(null, { status: 204 });
}
