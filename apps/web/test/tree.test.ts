import { describe, expect, it } from 'vitest';
import { applyOrder, flatten, onPage, placeAt } from '../src/lib/tree';
import type { Category } from '../src/lib/types';

const cat = (id: string, parentId: string | null, published = 0, isActive = true, position = 0): Category => ({ id, slug: id, name: id, description: null, imageUrl: null, parentId, position, isActive, published, _count: { products: published } });

describe('categorías', () => {
  it('dice qué sale en la página y por qué no', () => {
    const states = onPage([cat('digital', null), cat('streaming', 'digital', 3), cat('apk', 'digital', 2, false), cat('dentro', 'apk', 1), cat('nueva', 'digital'), cat('tienda', null), cat('audio', 'tienda'), cat('oculta', 'tienda', 0, false), cat('referidos', null), cat('apagada', null, 0, false), cat('x', 'apagada')]);
    expect(Object.fromEntries([...states].map(([id, s]) => [id, `${s.state} ${s.published}`]))).toEqual({ digital: 'shown 3', streaming: 'shown 3', apk: 'hidden 3', dentro: 'above 1', nueva: 'opening 0', tienda: 'opening 0', audio: 'opening 0', oculta: 'hidden 0', referidos: 'empty 0', apagada: 'hidden 0', x: 'above 0' });
  });
  it('pone una categoría antes de otra o al final, también si viene de otra línea', () => {
    const all = [cat('a', null), cat('a1', 'a'), cat('a2', 'a'), cat('a3', 'a'), cat('b', null), cat('b1', 'b')];
    expect(placeAt(all, 'a', 'a3', 'a1')).toEqual(['a3', 'a1', 'a2']);
    expect(placeAt(all, 'a', 'a1', null)).toEqual(['a2', 'a3', 'a1']);
    expect(placeAt(all, 'a', 'b1', 'a2')).toEqual(['a1', 'b1', 'a2', 'a3']);
    expect(placeAt(all, 'b', 'a1', 'ya-no-esta')).toEqual(['b1', 'a1']);
    expect(flatten(applyOrder(all, 'a', ['a1', 'b1', 'a2', 'a3'])).filter((i) => i.category.parentId === 'a').map((i) => i.category.id)).toEqual(['a1', 'b1', 'a2', 'a3']);
  });
});
