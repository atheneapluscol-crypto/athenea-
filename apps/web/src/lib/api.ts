import { LIVE_HEADER } from '@athenea/contracts/navegador';

export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly issues: { path: string; message: string }[] = []) { super(message); }
}

/** La conexión en vivo de esta pestaña (lib/together.ts): quien guarda no recibe el aviso de su propio cambio. */
export const tab = { conn: '' };

type Options = { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown };

export async function api<T = void>(path: string, { method = 'GET', body }: Options = {}): Promise<T> {
  const isFile = body instanceof FormData;
  const res = await fetch(`/api${path}`, {
    method, cache: 'no-store',
    ...(body === undefined ? {} : { body: isFile ? body : JSON.stringify(body) }),
    headers: { ...(body === undefined || isFile ? {} : { 'content-type': 'application/json' }), ...(tab.conn && method !== 'GET' ? { [LIVE_HEADER]: tab.conn } : {}) },
  }).catch(() => { throw new ApiError(0, 'Sin conexión con el servidor. Revisa tu internet e intenta de nuevo.'); });
  const text = await res.text();
  const data = text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : undefined;
  if (!res.ok) throw new ApiError(res.status, data?.message ?? 'El servidor no respondió. Intenta de nuevo en un momento.', data?.issues);
  return data as T;
}

export const query = (params: Record<string, string | number | undefined | null>) => {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return entries.length ? `?${new URLSearchParams(entries.map(([k, v]) => [k, String(v)]))}` : '';
};
