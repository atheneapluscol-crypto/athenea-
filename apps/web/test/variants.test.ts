import { describe, expect, it } from 'vitest';
import { neighbours } from '../src/lib/product-list';
import { addTerm, fromSaved, inTiles, isSingle, missingTerms, newVariant, perMonth, toSaved, without } from '../src/lib/variants';

const saved = (label: string, price: number | null = null) => fromSaved({ id: label, label, price, available: true });

describe('opciones de un producto', () => {
  it('se editan como se leen y lo que no se toca vuelve igual', () => {
    const v = saved('30 DIAS', 9000);
    expect(v.label).toBe('30 días');
    expect(toSaved(v)).toEqual({ label: '30 DIAS', price: 9000, available: true, sku: '', supplier: '', warehouse: '' });
    expect(toSaved({ ...v, label: '45 días' }).label).toBe('45 días');
    expect(toSaved(newVariant('60 días')).label).toBe('60 días');
  });
  it('al quitar una de las numeradas, las demás se vuelven a contar', () => {
    const [a, b, c] = [saved('Opción 1'), saved('Opción 2'), saved('Opción 3')];
    expect(without([a, b, c], a.key).map((v) => v.label)).toEqual(['Opción 1', 'Opción 2']);
    expect(without([a, b], a.key).map((v) => v.label)).toEqual(['Único']);
    expect(without([saved('30 DIAS'), saved('60 DIAS')], '30 DIAS').map((v) => v.label)).toEqual(['60 días']);
  });
  it('un precio único no muestra el nombre de la opción', () => {
    expect(isSingle([saved('ÚNICO')])).toBe(true);
    expect(isSingle([saved('30 DIAS')])).toBe(false);
    expect(isSingle([newVariant()])).toBe(false);
    expect(isSingle([saved('Único'), newVariant()])).toBe(false);
  });
  it('ofrece los plazos que faltan y los pone en orden', () => {
    const two = [saved('30 DIAS', 9000), saved('90 DIAS', 25000)];
    expect(missingTerms(two)).toEqual([60, 120, 180, 365]);
    expect(addTerm(two, 60).map((v) => v.label)).toEqual(['30 días', '60 días', '90 días']);
    expect(addTerm(two, 365).map((v) => v.label)).toEqual(['30 días', '90 días', '365 días']);
    expect(missingTerms([saved('360 DIAS')])).not.toContain(365);
    expect(missingTerms([saved('PRINCIPAL'), saved('SECUNDARIA')])).toEqual([]);
  });
  it('el primer plazo conserva el precio que ya había', () => {
    expect(addTerm([saved('Único', 9000)], 30)).toMatchObject([{ label: '30 días', price: 9000 }]);
  });
  it('avisa cuando un plazo largo sale más caro que ir de a 30 días', () => {
    const all = [saved('30 DIAS', 9000), saved('60 DIAS', 17000), saved('90 DIAS', 250000)];
    expect(all.map((v) => perMonth(all, v))).toEqual([null, { each: 8500, dear: false }, { each: 83333, dear: true }]);
  });
  it('los nombres largos van en renglones', () => {
    expect(inTiles([saved('30 DIAS'), newVariant()])).toBe(true);
    expect(inTiles([newVariant('1 pantalla Netflix, Salud')])).toBe(false);
  });
});

describe('pasar de un producto a otro', () => {
  const items = ['a', 'b', 'c'].map((id) => ({ id }));
  it('en la lista se detiene al final y en una cola vuelve al primero', () => {
    expect(neighbours(items, 'b', false)).toEqual({ at: 1, prev: { id: 'a' }, next: { id: 'c' } });
    expect(neighbours(items, 'c', false).next).toBeUndefined();
    expect(neighbours(items, 'c', true).next).toEqual({ id: 'a' });
    expect(neighbours([{ id: 'a' }], 'a', true).next).toBeUndefined();
  });
  it('si ya salió de la cola, sigue el primero que quede', () => {
    expect(neighbours(items, 'z', true).next).toEqual({ id: 'a' });
    expect(neighbours(items, 'z', false).next).toBeUndefined();
    // Lo que otra persona tiene abierto se salta; si no queda nada más, se comparte
    expect(neighbours(items, 'a', true, new Set(['b'])).next).toEqual({ id: 'c' });
    expect(neighbours(items, 'a', true, new Set(['b', 'c'])).next).toEqual({ id: 'b' });
    expect(neighbours(items, 'a', false, new Set(['b'])).next).toEqual({ id: 'b' });
  });
});
