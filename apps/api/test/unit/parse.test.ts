import { describe, expect, it } from 'vitest';
import { parsePrice, parseTable, readTable } from '../../src/modules/imports/parse.js';

const HEAD = ['SKU', 'Nombre', 'Categoría', 'Opción', 'Variante', 'Precio', 'Estado'];
const row = (over: Partial<Record<string, unknown>> = {}) => {
  const base: Record<string, unknown> = { SKU: 'N1', Nombre: 'Netflix', 'Categoría': 'Digital > Streaming', 'Opción': 'Duración', Variante: '30 días', Precio: '8.000', Estado: 'activo', ...over };
  return HEAD.map((h) => base[h]);
};

describe('parsePrice', () => {
  it.each([
    ['$ 4.700', 4700], ['4,700', 4700], ['1.250.000', 1_250_000], ['4700', 4700], ['4700.00', 4700], ['4.700,00', 4700], ['COP 8000', 8000], [8000, 8000], ['0', 0],
    ['', null], [null, null], ['Consultar', null],
  ])('%s -> %s', (raw, expected) => expect(parsePrice(raw)).toBe(expected));
  it.each(['12.5', '4.70', 'ocho mil', '-500', '1.2.3', 99.5, -1, 100_000_001, '1.234,567'])('rechaza %s en vez de adivinar', (raw) => expect(parsePrice(raw)).toBeUndefined());
});

describe('parseTable', () => {
  it('agrupa las filas de un mismo SKU en un producto', () => {
    const { products, errors, rows } = parseTable([HEAD, row(), row({ Variante: '60 días', Precio: '15.000' })]);
    expect(errors).toEqual([]);
    expect(rows).toBe(2);
    expect(products).toHaveLength(1);
    expect(products[0]).toMatchObject({ sku: 'N1', categoryPath: ['Digital', 'Streaming'], variants: [{ label: '30 días', price: 8000 }, { label: '60 días', price: 15000 }] });
  });
  it('señala la fila exacta de Excel y sigue revisando el resto', () => {
    const { errors } = parseTable([HEAD, row(), [], row({ SKU: 'N2', Precio: 'caro' }), row({ SKU: 'N3', Estado: 'xx' })]);
    expect(errors.map((e) => [e.row, e.column])).toEqual([[4, 'precio'], [5, 'estado']]);
  });
  it('un estado que no existe se señala, aunque tenga nombre de función', () => expect(parseTable([HEAD, row({ Estado: 'constructor' })]).errors.map((e) => e.column)).toEqual(['estado']));
  it('un producto con miles de variantes se señala sin demorarse', () => {
    const start = performance.now(), { products, errors } = parseTable([HEAD, ...Array.from({ length: 60_000 }, (_, i) => row({ Variante: `v${i}` }))]);
    expect([products[0]!.variants.length, errors[0]!.row, performance.now() - start < 4_000]).toEqual([100, 102, true]);
  });
  it('detecta variantes repetidas y SKU con dos nombres o categorías', () => {
    const { errors } = parseTable([HEAD, row(), row({ Variante: '30 DÍAS' }), row({ Nombre: 'Otro', Variante: 'b' }), row({ 'Categoría': 'Juegos', Variante: 'c' })]);
    expect(errors.map((e) => e.column)).toEqual(['variante', 'nombre', 'categoria']);
  });
  it('sin SKU usa el nombre, de forma estable', () => {
    const once = () => parseTable([HEAD, row({ SKU: '', Nombre: 'Música Pro' })]).products[0]!.sku;
    expect(once()).toBe('MUSICA-PRO');
    expect(once()).toBe(once());
  });
  it('avisa qué columnas obligatorias faltan', () => expect(parseTable([['sku', 'precio']]).errors.map((e) => e.column)).toEqual(['nombre', 'categoria']));
  it('no acepta archivos vacíos', () => expect(parseTable([HEAD]).errors).toHaveLength(1));
  it('recuerda qué columnas opcionales no venían', () => expect(parseTable([HEAD, row()]).columns).toEqual({ description: false, optionName: true, formUrl: false, imageUrls: false, status: true }));
  it('el formulario es un enlace de verdad, o nada', () => {
    const read = (value: string) => parseTable([[...HEAD, 'Formulario'], [...row(), value]]);
    expect(read(' https://forms.gle/abc ').products[0]?.formUrl).toBe('https://forms.gle/abc');
    expect(read('').products[0]?.formUrl).toBeNull();
    for (const bad of ['javascript:alert(1)', 'forms.gle/abc', 'https://']) expect(read(bad).errors[0]?.column, bad).toBe('formulario');
  });
  it('rechaza enlaces de imagen peligrosos', () => {
    expect(parseTable([[...HEAD, 'imagenes'], [...row(), 'javascript:alert(1)']]).errors[0]?.column).toBe('imagenes');
  });
});

describe('readTable', () => {
  it('lee CSV de Excel en español: punto y coma y Windows-1252', async () => {
    expect(await readTable(Buffer.from('nombre;categoría\nMúsica;Ñu\n', 'latin1'), 'a.csv')).toEqual([['nombre', 'categoría'], ['Música', 'Ñu']]);
  });
  it('lee CSV UTF-8 con BOM, comas y comillas', async () => {
    expect(await readTable(Buffer.from('\ufeffnombre,precio\n"A, B",10'), 'a.csv')).toEqual([['nombre', 'precio'], ['A, B', '10']]);
  });
});
