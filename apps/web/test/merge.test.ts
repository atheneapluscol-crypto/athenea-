import { describe, expect, it } from 'vitest';
import { merge, rebase, type Sheet } from '../src/lib/merge';
import type { Variant } from '../src/lib/variants';

const option = (key: string, label: string, price: number | null = 10_000, available = true): Variant => ({ key, raw: label, label, price, available, sku: '', supplier: '', warehouse: '' });
const base: Sheet = { name: 'NETFLIX', description: 'Una pantalla', categoryId: 'c1', optionName: 'Duración', formUrl: '', sku: '', status: 'ACTIVE', position: 0, imageUrls: ['/a.webp'], variants: [option('v1', '30 días'), option('v2', '60 días', 20_000)] };
const change = (over: Partial<Sheet>): Sheet => ({ ...structuredClone(base), ...over });
const labels = (form: Sheet) => form.variants.map((v) => v.label);

describe('dos personas en el mismo producto', () => {
  it('cada una cambió algo distinto: quedan los dos cambios', () => {
    const { form, clashes } = merge(base, change({ name: 'Netflix' }), change({ description: 'Dos pantallas' }));
    expect(clashes).toEqual([]);
    expect(form).toMatchObject({ name: 'Netflix', description: 'Dos pantallas' });
  });
  it('sin nada escrito, queda exactamente lo que guardó la otra', () => {
    const theirs = change({ name: 'X', imageUrls: ['/b.webp'], variants: [option('v2', '60 días', 5_000), option('v9', '90 días')] });
    expect(merge(base, base, theirs)).toEqual({ form: theirs, clashes: [] });
  });
  it('las dos cambiaron lo mismo: se conserva lo de quien edita y se pregunta', () => {
    const { form, clashes } = merge(base, change({ name: 'Mío' }), change({ name: 'Suyo' }));
    expect(form.name).toBe('Mío');
    expect(clashes).toMatchObject([{ key: 'name', label: 'Nombre', mine: 'Mío', theirs: 'Suyo' }]);
    expect(clashes[0]!.take(form).name).toBe('Suyo');
  });
  it('las dos escribieron lo mismo: no hay nada que preguntar', () => {
    expect(merge(base, change({ name: 'Igual' }), change({ name: 'Igual' })).clashes).toEqual([]);
  });
});

describe('dos personas en las opciones', () => {
  it('una cambia un precio y la otra otro', () => {
    const { form, clashes } = merge(base, change({ variants: [option('v1', '30 días', 11_000), base.variants[1]!] }), change({ variants: [base.variants[0]!, option('v2', '60 días', 22_000)] }));
    expect(clashes).toEqual([]);
    expect(form.variants.map((v) => v.price)).toEqual([11_000, 22_000]);
  });
  it('en la misma opción, una el precio y la otra que se agotó', () => {
    const { form, clashes } = merge(base, change({ variants: [option('v1', '30 días', 11_000), base.variants[1]!] }), change({ variants: [option('v1', '30 días', 10_000, false), base.variants[1]!] }));
    expect(clashes).toEqual([]);
    expect(form.variants[0]).toMatchObject({ price: 11_000, available: false });
  });
  it('el mismo precio: se pregunta, y elegir el de la otra no toca lo demás', () => {
    const { form, clashes } = merge(base, change({ name: 'Mío', variants: [option('v1', '30 días', 11_000), base.variants[1]!] }), change({ variants: [option('v1', '30 días', null), base.variants[1]!] }));
    expect(clashes).toMatchObject([{ key: 'v1.price', label: 'Precio de 30 días', mine: '$ 11.000', theirs: 'Consultar' }]);
    expect(clashes[0]!.take(form)).toMatchObject({ name: 'Mío', variants: [{ price: null }, { price: 20_000 }] });
  });
  it('la que agregó la otra entra en su lugar, y la que quitó se va', () => {
    const { form } = merge(base, base, change({ variants: [base.variants[0]!, option('v3', '45 días')] }));
    expect(labels(form)).toEqual(['30 días', '45 días']);
  });
  it('la que quitó quien edita no vuelve, y la que la otra quitó se queda si se acaba de tocar', () => {
    expect(labels(merge(base, change({ variants: [base.variants[0]!] }), base).form)).toEqual(['30 días']);
    expect(labels(merge(base, change({ variants: [base.variants[0]!, option('v2', '60 días', 1)] }), change({ variants: [base.variants[0]!] })).form)).toEqual(['30 días', '60 días']);
  });
  it('las dos agregaron la misma: queda una sola', () => {
    const { form, clashes } = merge(base, change({ variants: [...base.variants, { ...option('nueva', '90 días', 30_000), raw: undefined }] }), change({ variants: [...base.variants, option('v3', '90 DIAS', 30_000)] }));
    expect(clashes).toEqual([]);
    expect(form.variants.map((v) => v.key)).toEqual(['v1', 'v2', 'v3']);
  });
});

it('lo que se escribe mientras se guarda queda sobre lo guardado, sin repetir las opciones de precio', () => {
  const sent = change({ name: 'Netflix', variants: [option('nueva-1', '30 días'), option('nueva-2', '60 días')] });
  const written = { ...sent, description: 'Escrita mientras tanto', variants: [option('nueva-1', '30 días', 12_000), option('nueva-2', '60 días'), option('nueva-3', '90 días')] };
  const stored = { ...sent, sku: 'P1', variants: [option('v1', '30 días'), option('v2', '60 días')] };
  const form = rebase(sent, written, stored);
  expect(form).toMatchObject({ name: 'Netflix', sku: 'P1', description: 'Escrita mientras tanto' });
  expect(form.variants.map((v) => [v.key, v.price])).toEqual([['v1', 12_000], ['v2', 10_000], ['nueva-3', 10_000]]);
});
