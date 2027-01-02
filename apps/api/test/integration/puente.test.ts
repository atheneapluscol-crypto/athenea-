import { globSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startApp, type Harness } from './harness.js';

/** La web y la API se escriben aparte: aquí se comprueba que hablan de las mismas direcciones. Que hablen de los mismos datos lo revisa `contrato.ts`. */
let h: Harness;
beforeAll(async () => { h = await startApp(); });
afterAll(() => h.app.close());

const web = globSync('../web/src/**/*.{ts,tsx}').map((file) => ({ file, code: readFileSync(file, 'utf8') }));
const API = /['"`](?:\/api)?(\/(?:admin|applicants|auth|catalog|orders|referrals|site|support|training)(?:\/(?:\$\{[^}]*\}|[\w:-]+))*)(?=['"`?]|\$\{)/g;
/** Las fotos son direcciones que da la API, la salud la mira el servidor, los cambios los pregunta `paginas.mjs`, y el estado manual de hilos queda reservado en la API sin selector en el panel. */
const NOT_FROM_WEB = new Set(['GET /cambios', 'GET /auth/photo', 'GET /admin/people/:id/photo', 'GET /support/attachments/:file', 'PATCH /admin/support/:id/status', 'GET /health/live', 'GET /health/ready', 'GET /bot/catalogo', 'POST /bot/lista', 'POST /bot/respuesta', 'POST /bot/mensaje']);

it('cada dirección que usa la web existe en la API, y no hay rutas que nadie use', () => {
  const routes = h.routes(), fits = (path: string, used: string) => new RegExp(`^${path.replace(/:\w+/g, '(?:[^/]+)')}$`).test(used);
  const used = web.flatMap(({ file, code }) => [...code.matchAll(API)].map((m) => ({ file, path: m[1]!.replace(/\$\{[^}]*\}/g, 'x') })));
  expect(used.length).toBeGreaterThan(40);
  expect(used.filter((u) => !routes.some((r) => fits(r.path, u.path)))).toEqual([]);
  // `/admin/tasks/${id}` a veces se arma por partes: cuenta también la ruta sin su último parámetro
  const reached = (path: string) => used.some((u) => fits(path, u.path) || (path.endsWith('/:id') && u.path === path.slice(0, -4)));
  expect(routes.filter((r) => !NOT_FROM_WEB.has(`${r.method} ${r.path}`) && !reached(r.path)).map((r) => `${r.method} ${r.path}`)).toEqual([]);
});
