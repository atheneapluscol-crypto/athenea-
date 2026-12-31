import { describe, expect, it } from 'vitest';
import { mergeOptions, type SavedOption } from '../../src/modules/catalog/options.js';

const saved = (label: string, sku: string | null, price: number, more: Partial<SavedOption> = {}): SavedOption => ({ label, sku, price, available: true, supplier: null, warehouse: null, ...more });
const offer = (sku: string, price: number, supplier: string | null = null) => ({ label: 'Opción 1', sku, price, supplier });
const said = (all: SavedOption[]) => all.map((o) => `${o.label} ${o.sku} ${o.price}`);

describe('las opciones de un producto, cuando llega otra lista', () => {
  it('nuevo: quedan como vienen, y la del producto no repite su SKU', () => expect(said(mergeOptions('A', [], [offer('B', 5), offer('A', 9)], new Set(['A', 'B'])))).toEqual(['Opción 1 B 5', 'Opción 2 null 9']));
  it('cada una conserva su número aunque cambien los precios, y la nueva va al final', () => {
    const before = [saved('Opción 1', 'B', 5, { supplier: 'Dos', available: false }), saved('Opción 2', null, 9)], after = mergeOptions('A', before, [offer('C', 1), offer('A', 3), offer('B', 8)], new Set(['A', 'B', 'C']));
    expect(said(after)).toEqual(['Opción 1 B 8', 'Opción 2 null 3', 'Opción 3 C 1']);
    expect(after[0]).toMatchObject({ supplier: 'Dos', available: false });
  });
  it('la que el archivo no menciona se queda: puede ser de otro proveedor', () => expect(said(mergeOptions('A', [saved('Opción 1', null, 9), saved('Opción 2', 'B', 5)], [offer('A', 7)], new Set(['A'])))).toEqual(['Opción 1 null 7', 'Opción 2 B 5']));
  it('la que pasó a otro producto se va, y la que queda sola deja de numerarse', () => expect(said(mergeOptions('A', [saved('Opción 1', null, 9), saved('Opción 2', 'B', 5)], [offer('A', 7)], new Set(['A', 'B'])))).toEqual(['Único null 7']));
  it('las tallas que alguien le puso siguen, con el precio del producto', () => expect(said(mergeOptions('A', [saved('Talla S', null, 9), saved('Talla M', null, 9)], [offer('A', 7)], new Set(['A'])))).toEqual(['Talla S null 7', 'Talla M null 7']));
});
