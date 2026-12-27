import { describe, expect, it } from 'vitest';
import { ago, cop, describeAudit, pastDay, parseCop, plural, priceRange } from '../src/lib/format';
import { descendants, flatten } from '../src/lib/tree';
import type { Category } from '../src/lib/types';

const cat = (id: string, parentId: string | null, products: number): Category => ({ id, slug: id, name: id, description: null, imageUrl: null, parentId, position: 0, isActive: true, published: products, _count: { products } });

it('precios: ida y vuelta, y vacío es "Consultar"', () => {
  expect(parseCop(cop(1_234_567))).toBe(1_234_567);
  expect([parseCop(''), parseCop('$ '), parseCop('0')]).toEqual([null, null, 0]);
  expect([priceRange(null, null), priceRange(8000, 8000), priceRange(8000, 15000)]).toEqual(['Consultar', '$\u00a08.000', '$\u00a08.000 a $\u00a015.000']);
});
it('singular y plural', () => expect([plural(1, 'producto', 'productos'), plural(1200, 'producto', 'productos')]).toEqual(['1 producto', '1.200 productos']));
it('tiempo relativo', () => {
  const now = Date.parse('2026-12-26T12:00:00Z');
  expect([ago('2026-12-26T11:59:50Z', now), ago('2026-12-26T11:55:00Z', now), ago('2026-12-25T12:00:00Z', now)]).toEqual(['ahora', 'hace 5 minutos', 'ayer']);
});
describe('árbol', () => {
  const all = [cat('a', null, 1), cat('b', 'a', 2), cat('c', 'b', 4), cat('d', null, 0)];
  it('suma cada producto una sola vez', () => expect(flatten(all).map((i) => [i.path, i.depth, i.total])).toEqual([['a', 0, 7], ['a › b', 1, 6], ['a › b › c', 2, 4], ['d', 0, 0]]));
  it('encuentra toda la rama', () => expect([...descendants(all, 'a')]).toEqual(['a', 'b', 'c']));
});
it('la actividad se lee como una frase', () => {
  const id = crypto.randomUUID();
  expect([
    describeAudit('PUT', `/admin/catalog/products/${id}`), describeAudit('PATCH', '/admin/catalog/products'), describeAudit('DELETE', `/admin/catalog/categories/${id}`),
    describeAudit('POST', `/admin/imports/${id}/confirm`), describeAudit('POST', '/admin/imports'), describeAudit('PUT', '/admin/site/hero'), describeAudit('PATCH', `/admin/orders/${id}`),
    describeAudit('POST', `/admin/training/courses/${id}/lessons`), describeAudit('PUT', `/admin/training/courses/${id}/lessons/order`), describeAudit('PUT', `/admin/training/courses/${id}`), describeAudit('DELETE', `/admin/training/lessons/${id}`),
    describeAudit('POST', '/admin/users'), describeAudit('POST', `/admin/users/${id}/reset-link`),
  ]).toEqual([
    'Editó un producto', 'Editó varios productos a la vez', 'Eliminó una categoría', 'Aplicó una carga masiva', 'Subió un archivo de productos', 'Editó la portada', 'Cambió el estado de una consulta',
    'Creó un video o una guía', 'Reordenó los videos y las guías', 'Editó una capacitación', 'Eliminó un video o una guía', 'Agregó a una persona al equipo', 'Generó un enlace de acceso',
  ]);
});
it('el día de una consulta se dice como lo diría una persona', () => {
  const now = Date.parse('2027-01-02T03:00:00Z'); // 1 de enero, 10 p. m. en Colombia
  expect(['2027-01-01T15:00:00Z', '2027-01-01T03:00:00Z', '2026-12-25T15:00:00Z'].map((d) => pastDay(d, now))).toEqual(['Hoy', 'Ayer', 'Viernes 25 de diciembre de 2026']);
});
