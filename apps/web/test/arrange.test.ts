import { describe, expect, it } from 'vitest';
import { inOrder, place } from '@/lib/arrange';

describe('ordenar arrastrando', () => {
  it('pone una pieza antes de otra, o al final', () => {
    const ids = ['a', 'b', 'c'];
    expect([place(ids, 'c', 'a'), place(ids, 'a', 'c'), place(ids, 'a', null), place(ids, 'b', 'b')].map((x) => x.join(''))).toEqual(['cab', 'bac', 'bca', 'acb']);
  });
  it('aplica el orden sin inventar lo que ya no está', () => { expect(inOrder([{ id: 'a' }, { id: 'b' }], ['b', 'x', 'a']).map((i) => i.id)).toEqual(['b', 'a']); });
});
