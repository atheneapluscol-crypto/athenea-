import { describe, expect, it } from 'vitest';
import { BLOCKS, SECTIONS, readPreferences, storable } from '@athenea/contracts';
import { productSlug } from '../../src/modules/catalog/catalog-write.service.js';
import { buildTree, collectIds, createsCycle, findNode, type FlatCategory } from '../../src/modules/catalog/tree.js';
import { parsePrice, parseTable } from '../../src/modules/imports/parse.js';
import { orderMessage, orderTotal } from '../../src/modules/orders/message.js';
import { since, trendRange } from '../../src/modules/orders/periods.js';
import { validAnswers } from '../../src/modules/training/progress.service.js';
import { formatCop, normalize, shortCode, slugify } from '../../src/platform/text.js';

/** Miles de casos al azar contra una segunda forma, más lenta y evidente, de calcular lo mismo. La semilla sale en el nombre: un fallo se repite igual. */
const SEED = Number(process.env.SEED ?? Date.now() % 1e9);
let state = SEED;
const random = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const n = (max: number) => Math.floor(random() * max), pick = <T>(list: readonly T[]) => list[n(list.length)]!;
const times = (count: number, run: () => void) => { for (let i = 0; i < count; i++) run(); };
const word = () => Array.from({ length: n(12) }, () => pick([...'aAñÑáÉ 9.-_>;"%\\/🚀ß\0\ud83d\ude80\t\n€'])).join('');

describe(`al azar, semilla ${SEED}`, () => {
  it('direcciones: siempre válidas, estables y sin tildes', () => times(5_000, () => {
    const text = word() + word(), slug = slugify(text, 1 + n(80));
    expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(normalize(normalize(text))).toBe(normalize(text));
    expect(productSlug(text, 'SKU')).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*-[0-9a-f]{6}$/);
    const kept = storable(text);
    expect([kept.includes('\0'), kept.isWellFormed(), storable(kept)]).toEqual([false, true, kept]);
  }));
  it('códigos: ocho letras que no se confunden, sin repetirse', () => {
    const codes = Array.from({ length: 20_000 }, shortCode);
    expect(codes.every((c) => /^[2-9A-HJKMNP-Z]{8}$/.test(c))).toBe(true);
    expect(new Set(codes).size).toBe(codes.length);
  });
  it('precios de un Excel: todas las formas de escribir un precio dan ese precio', () => times(5_000, () => {
    const price = n(100_000_001), plain = String(price), dots = price.toLocaleString('de-DE'), commas = price.toLocaleString('en-US');
    for (const written of [price, plain, dots, commas, `$ ${dots}`, `$${commas}`, ` ${plain} `, `${dots} COP`, `${plain}.00`, `${dots},00`, `${commas}.00`, formatCop(price)]) expect(parsePrice(written), String(written)).toBe(price);
    expect(parsePrice(`-${plain === '0' ? '1' : plain}`)).toBeUndefined();
  }));
  it('total de una consulta: igual sumando a mano, y el mensaje lo dice', () => times(2_000, () => {
    const items = Array.from({ length: 1 + n(50) }, () => ({ productName: `P${n(99)}`, variantLabel: pick(['Único', '30 DIAS']), unitPrice: n(5) ? n(100_000_001) : null, quantity: 1 + n(99) }));
    let total = 0n; for (const i of items) if (i.unitPrice !== null) total += BigInt(i.unitPrice) * BigInt(i.quantity);
    expect(BigInt(orderTotal(items))).toBe(total);
    const message = orderMessage({ code: 'ABC', items });
    expect(message.split('\n')).toHaveLength(1 + items.length + (total ? 1 : 0));
    if (total) expect(message).toContain(formatCop(total));
  }));
  it('periodos: los mismos días que dice un calendario de Bogotá', () => {
    const calendar = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }), hour = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const day = (at: number | Date) => calendar.format(at), before = (text: string, days: number) => new Date(Date.parse(`${text}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
    times(2_000, () => {
      const now = Date.UTC(2020 + n(20), n(12), 1 + n(28), n(24), n(60), n(60)) + n(1000), today = day(now);
      for (const [period, back] of [['TODAY', 0], ['WEEK', 6], ['MONTH', 29]] as const) { const from = since(period, now); expect([day(from), hour.format(from), day(from.getTime() - 1)]).toEqual([before(today, back), '00:00:00', before(today, back + 1)]); }
      const [days, weeks, months] = (['DAY', 'WEEK', 'MONTH'] as const).map((by) => trendRange(by, now));
      expect(days!.keys).toEqual(Array.from({ length: 30 }, (_, i) => before(today, 29 - i)));
      const monday = Array.from({ length: 7 }, (_, i) => before(today, i)).find((d) => new Date(`${d}T12:00:00Z`).getUTCDay() === 1)!;
      expect(weeks!.keys).toEqual(Array.from({ length: 12 }, (_, i) => before(monday, (11 - i) * 7)));
      expect(months!.keys.at(-1)).toBe(`${today.slice(0, 7)}-01`);
      expect(new Set(months!.keys.map((k) => k.slice(5, 7))).size).toBe(12);
      // Se compara contra un tramo igual de largo, que termina antes de que empiece el de ahora
      for (const range of [days!, weeks!]) { expect(range.previous.to.getTime() - range.previous.from.getTime()).toBe(now - range.from.getTime()); expect(range.previous.to < range.from).toBe(true); }
      for (const range of [days!, weeks!, months!]) expect(day(range.from)).toBe(range.keys[0]);
    });
  });
  it('categorías: el árbol, sus cuentas y sus ciclos, contra recorrerlas una por una', () => times(400, () => {
    const all: FlatCategory[] = Array.from({ length: 1 + n(25) }, (_, i) => ({ id: `c${i}`, slug: `s${i}`, name: word(), description: null, imageUrl: null, parentId: i && n(3) ? `c${n(i)}` : null, position: n(4), isActive: n(6) > 0 }));
    const byId = new Map(all.map((c) => [c.id, c])), counts = new Map(all.filter(() => n(2)).map((c) => [c.id, n(20)]));
    const up = (id: string) => { const path = []; for (let at = byId.get(id); at; at = at.parentId ? byId.get(at.parentId) : undefined) path.push(at); return path; };
    const visible = all.filter((c) => up(c.id).every((p) => p.isActive)), tree = buildTree(all.toSorted(() => random() - 0.5), counts);
    expect(collectIds(tree).toSorted()).toEqual(visible.map((c) => c.id).toSorted());
    for (const c of visible) expect(findNode(tree, c.slug)!.productCount).toBe(visible.filter((v) => up(v.id).includes(c)).reduce((sum, v) => sum + (counts.get(v.id) ?? 0), 0));
    const parents = new Map(all.map((c) => [c.id, c.parentId])), [moved, to] = [pick(all), pick(all)];
    expect(createsCycle(parents, moved.id, to.id)).toBe(up(to.id).includes(moved));
  }));
  it('un Excel revuelto nunca se cae, y lo que pasa la revisión cumple todas las reglas', () => {
    let good = 0;
    times(1_500, () => {
      const cell = { sku: () => pick(['', 'A-1', 'B', word()]), nombre: () => pick(['NETFLIX', 'DISNEY', word()]), categoria: () => pick(['X', 'X > Y', word()]), variante: () => pick(['', '30 DIAS', `${n(5)}`, word()]), precio: () => pick([1000, '4.700', '', null, word()]), estado: () => pick(['', 'activo', 'Borrador', word()]) };
      const clean = n(2) > 0, rows = Array.from({ length: n(5) }, (_, i) => (clean ? [`K${i}`, `P${i}`, 'X > Y', '1 MES', n(9_999), 'activo'] : Object.values(cell).map((make) => make())));
      const { products, errors } = parseTable([Object.keys(cell), ...rows]);
      if (errors.length) return;
      good++;
      expect(new Set(products.map((p) => p.sku)).size).toBe(products.length);
      for (const p of products) {
        expect(p.sku).toMatch(/^[A-Za-z0-9._-]{1,80}$/); expect(p.name).not.toBe(''); expect(p.categoryPath.length).toBeGreaterThan(0);
        expect(new Set(p.variants.map((v) => v.label.toLowerCase())).size).toBe(p.variants.length);
        for (const v of p.variants) { expect(v.label).not.toContain('\0'); expect(v.price === null || (Number.isInteger(v.price) && v.price >= 0)).toBe(true); }
      }
    });
    expect(good).toBeGreaterThan(200);
  });
  it('los gustos guardados y las respuestas de una encuesta, por dañados que vengan, salen siempre utilizables', () => times(3_000, () => {
    const junk = (depth = 2): unknown => (depth ? pick([() => word(), () => n(9), () => null, () => [junk(depth - 1)], () => ({ [word()]: junk(depth - 1) })]) : () => undefined)();
    const saved = { theme: junk(), menu: pick([junk(), ['productos', 'productos', 'x']]), blocks: junk(), start: pick(['resumen', junk()]), [word()]: junk() }, read = readPreferences(pick([saved, junk()]));
    expect(readPreferences(JSON.parse(JSON.stringify(read)))).toEqual(read);
    expect([new Set(read.menu).size, new Set(read.blocks).size]).toEqual([SECTIONS.length, BLOCKS.length]);
    const kept = validAnswers([{ id: 'a', kind: 'scale', text: 'x' }, { id: 'b', kind: 'choice', text: 'x', options: ['1', '2'] }, { id: 'c', kind: 'text', text: 'x' }], { a: junk(), b: pick(['1', '3', junk()]), c: junk(), d: 1, __proto__: 3 } as never);
    expect(Object.keys(kept).every((k) => ['a', 'b', 'c'].includes(k)) && (kept.a === undefined || typeof kept.a === 'number') && (kept.b === undefined || ['1', '2'].includes(kept.b as string))).toBe(true);
  }));
});
