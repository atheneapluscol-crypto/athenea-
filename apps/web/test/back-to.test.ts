import { expect, it } from 'vitest';
import { backTo } from '@/lib/back-to';

it('después de entrar solo se vuelve a una página del panel', () => {
  expect(backTo('/panel/productos?estado=DRAFT#fin')).toBe('/panel/productos?estado=DRAFT#fin');
  for (const bad of [undefined, null, ['/panel'], '', '/', '/panelista', '//otro.com/panel', '/\\otro.com/panel', 'https://otro.com/panel', '/panel/../salir', '/\t/otro.com/panel', 'javascript:alert(1)', '/panel/%2e%2e/salir']) expect(backTo(bad), String(bad)).toBe('/panel');
});
