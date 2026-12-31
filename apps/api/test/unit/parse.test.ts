import { describe, expect, it } from 'vitest';
import { parsePrice, parseTable, readTable } from '../../src/modules/imports/parse.js';
import { matchPhotos } from '../../src/modules/imports/photos.js';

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
  it('recuerda qué columnas opcionales no venían', () => expect(parseTable([HEAD, row()]).columns).toEqual({ variants: true, warehouse: false, supplier: false, optionSku: false, description: false, optionName: true, formUrl: false, status: true }));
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

describe('la plantilla de la Tienda', () => {
  const STORE = ['SKU', 'CATEGORIA', 'NOMBRE', 'BODEGA', 'PRECIO'], one = ['ATHEST00001', 'Tecnologia', 'Combo caneca x6', 'BOGOTA', '103000'];
  it('lee cada dato, y cada categoría queda como sección de la Tienda', () => {
    const { products, errors, store } = parseTable([STORE, one, ['ATHEST00002', 'TIENDA > Aseo', 'Trapero', '', '']]);
    expect([errors, store]).toEqual([[], true]);
    expect(products).toMatchObject([
      { sku: 'ATHEST00001', name: 'Combo caneca x6', categoryPath: ['TIENDA', 'TECNOLOGIA'], status: 'ACTIVE', variants: [{ label: 'Único', price: 103_000, sku: 'ATHEST00001', warehouse: 'BOGOTA', supplier: null }] },
      { sku: 'ATHEST00002', categoryPath: ['TIENDA', 'ASEO'], variants: [{ price: null, warehouse: null }] },
    ]);
  });
  it('con otro nombre de la línea, también', () => expect(parseTable([STORE, one], 'Mi Tienda').products[0]!.categoryPath).toEqual(['MI TIENDA', 'TECNOLOGIA']));
  it('la foto puede venir en su columna', () => expect(parseTable([[...STORE, 'IMAGEN'], [...one, 'https://a.co/1.jpg']]).products[0]!.imageUrls).toEqual(['https://a.co/1.jpg']));
  it('un SKU en dos filas se señala por su nombre', () => expect(parseTable([STORE, one, one]).errors).toEqual([{ row: 3, column: 'sku', message: 'El SKU ATHEST00001 está en más de una fila' }]));
  describe('varios proveedores del mismo producto', () => {
    const FULL = [...STORE, 'NOMBRE BODEGA', 'PROVEEDOR'];
    const offer = (sku: string, name: string, price: string, supplier = 'Uno', place = 'Norte', category = 'Hogar') => [sku, category, name, 'BOGOTA', price, place, supplier];
    const read = (rows: string[][], stocked?: Parameters<typeof parseTable>[2]) => { const got = parseTable([FULL, ...rows], 'TIENDA', stocked); expect(got.errors).toEqual([]); return got; };
    const has = (sku: string, name: string) => ({ sku, name, path: ['TIENDA', 'HOGAR'] });
    const short = ({ products }: { products: { sku: string; variants: { label: string; price: number | null; sku?: string | null }[] }[] }) => products.map((p) => [p.sku, ...p.variants.map((v) => `${v.label} ${v.sku} ${v.price}`)]);

    it('se llaman igual: un solo producto, con una opción por proveedor, de la más barata a la más cara', () => {
      const got = read([offer('A', 'Lámpara LED', '50000'), offer('B', 'Trapero', '9000'), offer('C', 'lampara  led', '42000', 'Dos'), offer('D', 'LÁMPARA LED', '', 'Tres')]);
      expect(short(got)).toEqual([['A', 'Opción 1 C 42000', 'Opción 2 A 50000', 'Opción 3 D null'], ['B', 'Único B 9000']]);
      expect(got.products[0]!.variants[0]).toMatchObject({ supplier: 'Dos', warehouse: 'Norte · BOGOTA' });
    });
    it('del mismo proveedor en otra bodega es otra opción; la misma oferta repetida, no', () => {
      const got = read([offer('A', 'Silla', '100'), offer('B', 'Silla', '100', 'Uno', 'Sur'), offer('C', 'Silla', '100', 'UNO '), offer('D', 'Silla', '120')]);
      expect(short(got)).toEqual([['A', 'Opción 1 A 100', 'Opción 2 B 100', 'Opción 3 D 120']]);
      expect([got.same, got.products[0]!.variants[0]!.also]).toEqual([1, ['C']]);
    });
    it('en categorías distintas va en la primera que diga algo', () => {
      expect(read([offer('A', 'Silla', '1', 'Uno', 'N', 'Otro'), offer('B', 'Silla', '2', 'Uno', 'N', 'Hogar'), offer('C', 'Silla', '3', 'Uno', 'N', 'Cocina')]).products[0]!.categoryPath).toEqual(['TIENDA', 'HOGAR']);
      expect(read([offer('A', 'Mesa', '1', 'Uno', 'N', 'Otro')]).products[0]!.categoryPath).toEqual(['TIENDA', 'OTRO']);
    });
    it.each([['Norte', 'CALI', 'Norte · CALI'], ['Bodega Cali', 'CALI', 'Bodega Cali'], ['Sin bodega', 'Sin bodega', 'Sin bodega'], ['Sin bodega', 'CALI', 'CALI'], ['', 'CALI', 'CALI'], ['Norte', '', 'Norte'], ['Norte', 'Sin bodega', 'Norte'], ['', '', null]])(
      'la bodega «%s» de «%s» se lee %s', (name, city, said) => expect(read([['A', 'Hogar', 'Silla', city, '1', name, 'Uno']]).products[0]!.variants[0]!.warehouse).toBe(said));

    it('lo que ya está en el catálogo manda: vuelve a su producto, y lo que quedó separado sigue separado', () => {
      const rows = [offer('NUEVO', 'Silla', '90'), offer('B', 'Silla', '100'), offer('A', 'Silla', '120'), offer('Z', 'Silla', '500')];
      expect(short(read(rows, { owners: { A: 'A', B: 'A', Z: 'Z' }, products: [has('A', 'Silla'), has('Z', 'Silla')] }))).toEqual([['A', 'Opción 1 NUEVO 90', 'Opción 2 B 100', 'Opción 3 A 120'], ['Z', 'Único Z 500']]);
    });
    it('la lista de otro proveedor se suma al que ya se llama así, sin cambiarle el nombre ni la categoría', () => {
      const got = read([offer('N', 'SILLA', '90', 'Tres', 'Sur', 'Oficina')], { owners: { A: 'A' }, products: [has('A', 'Silla')] });
      expect(got.products).toMatchObject([{ sku: 'A', name: 'Silla', categoryPath: ['TIENDA', 'HOGAR'], variants: [{ sku: 'N', price: 90 }] }]);
      expect(short(read([offer('N', 'SILLA', '90')], { owners: { A: 'A' }, products: [{ ...has('A', 'Silla'), archived: true }] }))).toEqual([['N', 'Único N 90']]);
    });
    it('si a una de sus filas le cambian el nombre, esa se vuelve otro producto', () => {
      const stocked = { owners: { A: 'A', B: 'A', C: 'A' }, products: [has('A', 'Silla')] };
      expect(short(read([offer('B', 'Mesa', '100'), offer('A', 'Silla', '120')], stocked))).toEqual([['B', 'Único B 100'], ['A', 'Único A 120']]);
      expect(short(read([offer('B', 'Mesa', '100'), offer('C', 'Silla', '120')], stocked))).toEqual([['B', 'Único B 100'], ['A', 'Único C 120']]);
      expect(short(read([offer('A', 'Silla alta', '100'), offer('C', 'Silla', '120')], stocked))).toEqual([['A', 'Único A 100'], ['C', 'Único C 120']]);
    });
  });
  it('el catálogo exportado, que también trae la bodega, sigue siendo el catálogo', () => {
    const { products, store } = parseTable([[...HEAD, 'bodega'], [...row({ 'Categoría': 'VIAJES' }), 'CALI']]);
    expect([store, products[0]!.categoryPath, products[0]!.variants[0]!.warehouse]).toEqual([false, ['VIAJES'], 'CALI']);
  });
});

describe('de qué producto es una foto', () => {
  const list = [{ sku: 'ATHEST00001', name: 'combo caneca x6', skus: ['ATHEST00001', 'ATHEST00009'] }, { sku: 'ATHEST00002', name: 'linterna con zoom' }, { sku: 'ATHEST00003', name: 'linterna con zoom' }, { sku: 'A-2', name: 'otro' }];
  it.each([
    ['ATHEST00001.jpg', 'ATHEST00001', 0], ['athest00001.JPEG', 'ATHEST00001', 0], ['ATHEST00001-2.png', 'ATHEST00001', 2], ['ATHEST00001 (3).webp', 'ATHEST00001', 3], ['ATHEST00001_10.jpg', 'ATHEST00001', 10],
    ['ATHEST00001 vista de frente.jpg', 'ATHEST00001', 0], ['fotos/ATHEST00001.jpg', 'ATHEST00001', 0], ['A-2.jpg', 'A-2', 0], ['Combo Caneca X6.jpg', 'ATHEST00001', 0], ['combo caneca x6 (1).jpg', 'ATHEST00001', 1], ['ATHEST00009-2.jpg', 'ATHEST00001', 2],
  ])('%s', (file, sku, at) => expect(matchPhotos([file], list)).toEqual([{ sku, at }]));
  it.each(['ATHEST000011.jpg', 'IMG_2024.jpg', 'linterna con zoom.jpg', '.jpg', ''])('%s no se adivina', (file) => expect(matchPhotos([file], list)).toEqual([null]));
});

describe('readTable', () => {
  it('lee CSV de Excel en español: punto y coma y Windows-1252', async () => {
    expect(await readTable(Buffer.from('nombre;categoría\nMúsica;Ñu\n', 'latin1'), 'a.csv')).toEqual([['nombre', 'categoría'], ['Música', 'Ñu']]);
  });
  it('lee CSV UTF-8 con BOM, comas y comillas', async () => {
    expect(await readTable(Buffer.from('\ufeffnombre,precio\n"A, B",10'), 'a.csv')).toEqual([['nombre', 'precio'], ['A, B', '10']]);
  });
});
