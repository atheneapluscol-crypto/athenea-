import { expect, it, vi } from 'vitest';
import { GET } from '@/app/version/route';
import { pageChange, type Click } from '@/lib/version';

const here = 'https://athenea.co/catalogo?q=netflix';
const click = (over: Partial<Click>): Click => ({ href: '/capacitaciones', target: '', download: false, button: 0, modified: false, ...over });

it('solo toma los clics que cambian de página en esta pestaña', () => {
  expect(pageChange(click({}), here)).toBe('https://athenea.co/capacitaciones');
  expect(pageChange(click({ href: '/catalogo?q=disney' }), here)).toBe('https://athenea.co/catalogo?q=disney');
  for (const other of [{ href: 'https://wa.me/57300' }, { href: '#contacto' }, { href: '/catalogo?q=netflix#contacto' }, { target: '_blank' }, { download: true }, { button: 1 }, { modified: true }]) expect(pageChange(click(other), 'https://athenea.co/catalogo?q=netflix')).toBeNull();
});
it('la versión nunca se guarda en caché', () => expect(GET().headers.get('cache-control')).toBe('no-store'));

it('las respuestas de la API se guardan aparte en cada versión de la web', async () => {
  vi.stubEnv('VERSION', 'abc123'); vi.resetModules();
  const fetched = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({}));
  await (await import('@/lib/public-api')).getSite();
  expect(fetched.mock.calls[0]![1]!.headers).toMatchObject({ 'x-web-version': 'abc123' });
  vi.unstubAllEnvs(); fetched.mockRestore();
});
