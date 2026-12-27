export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly issues: { path: string; message: string }[] = []) { super(message); }
}

type Options = { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown };

export async function api<T = void>(path: string, { method = 'GET', body }: Options = {}): Promise<T> {
  const isFile = body instanceof FormData;
  const res = await fetch(`/api${path}`, {
    method, cache: 'no-store', redirect: 'manual',
    ...(body === undefined ? {} : { body: isFile ? body : JSON.stringify(body) }),
    ...(body === undefined || isFile ? {} : { headers: { 'content-type': 'application/json' } }),
  }).catch(() => { throw new ApiError(0, 'Sin conexión con el servidor. Revisa tu internet e intenta de nuevo.'); });
  // La API nunca redirige: es Cloudflare, que cada tanto vuelve a pedir el código al correo antes de dejar pasar al panel
  if (res.type === 'opaqueredirect') throw new ApiError(0, 'Por seguridad hay que confirmar tu correo otra vez. Abre el panel en otra pestaña, confírmalo y vuelve aquí: no pierdes lo que escribiste.');
  const text = await res.text();
  const data = text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : undefined;
  if (!res.ok) throw new ApiError(res.status, data?.message ?? 'El servidor no respondió. Intenta de nuevo en un momento.', data?.issues);
  return data as T;
}

export const query = (params: Record<string, string | number | undefined | null>) => {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return entries.length ? `?${new URLSearchParams(entries.map(([k, v]) => [k, String(v)]))}` : '';
};
