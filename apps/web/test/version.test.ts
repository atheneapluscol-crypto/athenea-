import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, it } from 'vitest';
import { GET } from '@/app/version/route';
import { pageChange, type Click } from '@/lib/version';

const here = 'https://athenea.co/catalogo?q=netflix';
const click = (over: Partial<Click>): Click => ({ href: '/capacitaciones', target: '', download: false, button: 0, modified: false, ...over });

it('solo toma los clics que cambian de página en esta pestaña', () => {
  expect(pageChange(click({}), here)).toBe('https://athenea.co/capacitaciones');
  expect(pageChange(click({ href: '/catalogo?q=disney' }), here)).toBe('https://athenea.co/catalogo?q=disney');
  for (const other of [{ href: 'https://wa.me/57300' }, { href: '#contacto' }, { href: '/catalogo?q=netflix#contacto' }, { target: '_blank' }, { download: true }, { button: 1 }, { modified: true }]) expect(pageChange(click(other), 'https://athenea.co/catalogo?q=netflix')).toBeNull();
});
it('la versión nunca se guarda en caché, y dice de qué cambio es', () => {
  process.env.COMMIT = 'c0ffee';
  expect([GET().headers.get('cache-control'), GET().headers.get('x-commit')]).toEqual(['no-store', 'c0ffee']);
});

it('las respuestas de la API se guardan aparte en cada versión de la web', async () => {
  const heard: unknown[] = [], api = createServer((req, res) => { heard.push([req.url, req.headers['x-web-version'], req.headers['x-web-key']]); res.setHeader('content-type', 'application/json').end('{"hero":1}'); });
  await new Promise<void>((r) => api.listen(0, '127.0.0.1', r));
  Object.assign(process.env, { VERSION: 'abc123', WEB_SERVER_KEY: 'clave', API_URL: `http://127.0.0.1:${(api.address() as AddressInfo).port}` });
  const { getSite } = await import('@/lib/public-api');
  expect(await getSite()).toEqual({ hero: 1 });
  expect(heard).toEqual([['/site', 'abc123', 'clave']]);
  api.closeAllConnections(); await new Promise((r) => api.close(r));
  await expect(getSite()).rejects.toThrow('La API no responde');
});
