import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { CODE, startApp, type Harness, type Method } from './harness.js';

/** El panel en su propio dominio: desde el de la página no existe, y ninguno de los dos puede escribir en lo del otro. */
const SITE = 'web.test', PANEL = 'panel.web.test';
const DOORS: Record<string, string>[] = [{ host: SITE }, { host: SITE, 'x-forwarded-host': PANEL, forwarded: `host=${PANEL}` }, { host: `${PANEL}.malo.test` }];
let h: Harness, cookie: string;
beforeAll(async () => { process.env.PANEL_URL = `https://${PANEL}/`; h = await startApp(); });
afterAll(async () => { delete process.env.PANEL_URL; await h.app.close(); });
beforeEach(async () => {
  await h.reset();
  await h.admin();
  cookie = h.cookieOf((await login(PANEL)).headers);
});

const login = (host: string) => h.call('POST', '/auth/login', { headers: { host }, body: { code: CODE } });
const inPanel = (path: string) => /^\/(admin|auth)(\/|$)/.test(path);
const all = () => h.routes().map((r) => ({ ...r, url: r.path.replace(/:\w+/g, randomUUID()) }));

it('desde la página, ninguna ruta del panel existe: ni con la sesión del dueño ni diciendo venir del panel', async () => {
  const routes = all().filter((r) => inPanel(r.path));
  expect(routes.length).toBeGreaterThan(40);
  // En serie: con los módulos nuevos ya son más de MAX_IN_FLIGHT (80) y en paralelo el servidor responde 503.
  for (const { method, url } of routes) {
    for (const headers of DOORS) {
      const { status, body } = await h.call(method, url, { cookie, headers });
      expect([status, body], `${method} ${url}`).toEqual([404, { statusCode: 404, error: 'Not Found', message: `Cannot ${method} ${url}` }]);
    }
    expect((await h.call(method, url, { headers: { host: PANEL } })).status, `${method} ${url} por su puerta`).not.toBe(404);
  }
});

it('fuera del panel no queda ninguna ruta que pida sesión', async () => {
  // `/support/*` usa su propia cookie de cédula (`athenea_support`), independiente de la sesión del panel.
  await Promise.all(all().filter((r) => !inPanel(r.path) && !r.path.startsWith('/support/')).map(async ({ method, url }) => expect((await h.call(method, url, { headers: { host: SITE } })).status, `${method} ${url}`).not.toBe(401)));
});

it('cada dominio escribe solo en lo suyo', async () => {
  const send = async (method: Method, url: string, host: string, origin: string) => (await h.call(method, url, { cookie, headers: { host, origin: `https://${origin}` }, body: [] })).status;
  expect(await send('POST', '/admin/catalog/categories', PANEL, PANEL)).toBe(400);
  for (const origin of [SITE, 'malo.test', `${PANEL}.malo.test`]) expect(await send('POST', '/admin/catalog/categories', PANEL, origin), origin).toBe(403);
  expect(await send('POST', '/orders', SITE, PANEL)).toBe(403);
  expect(await send('POST', '/orders', SITE, SITE)).toBe(400);
});

it('la sesión se queda en el dominio del panel, y ninguna otra web puede leer lo que responde', async () => {
  const entered = await login(PANEL), set = String(entered.headers['set-cookie']);
  expect(set).toMatch(/HttpOnly/i);
  expect(set).not.toMatch(/Domain=/i);
  for (const method of ['GET', 'OPTIONS'] as Method[]) {
    const { headers } = await h.call(method, '/auth/me', { cookie, headers: { host: PANEL, origin: `https://${SITE}`, 'access-control-request-method': 'PUT' } });
    expect(Object.keys(headers).filter((k) => k.startsWith('access-control'))).toEqual([]);
  }
});
