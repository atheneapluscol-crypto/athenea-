import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FIGURES, PARTS, SHEET } from '../figures/figures';
import { imageRetry, WAITS, type Shot } from '../src/lib/image-retry';
import { listingUrl, pageFrom, pagesNear, SORTS, sortFrom, type Sort } from '../src/lib/listing-url';
import { avifSet, picture, shared, small } from '../src/lib/picture';

const OWN = 'https://cdn.co/img/0123456789abcdef-1254x800-0a1f3c/1254.webp', OTHER = 'https://otro.co/foto.jpg';

describe('fotos', () => {
  it('la nuestra ofrece varios tamaños, ninguno más grande de lo que hace falta, y se ve su color mientras llega', () => {
    const { srcSet, src, style } = picture(OWN, '50vw', 640);
    expect(srcSet!.split(', ').map((s) => s.split(' ')[1])).toEqual(['160w', '320w', '480w', '640w']);
    expect(src).toMatch(/\/640\.webp$/);
    expect(style).toEqual({ backgroundColor: '#0a1f3c' });
    expect(picture(OWN, '100vw').src).toBe(OWN);
  });
  it('en AVIF ofrece los mismos tamaños que en WebP, y nada si la foto no es nuestra', () => {
    expect(avifSet(OWN, 640)).toBe(picture(OWN, '50vw', 640).srcSet!.replaceAll('.webp', '.avif'));
    expect(avifSet(OTHER)).toBeUndefined();
  });
  it('la que aún está en otro sitio va directa, sin decirle de dónde se visita', () => expect(picture(OTHER, '50vw')).toEqual({ src: OTHER, referrerPolicy: 'no-referrer' }));
  it('miniatura y vista previa del enlace', () => {
    expect([small(OWN), small(OWN, 5000), small(OTHER)]).toEqual([OWN.replace('1254.webp', '160.webp'), OWN, OTHER]);
    expect(shared(OWN)).toEqual({ openGraph: { images: [OWN.replace('1254.webp', 'compartir.jpg')] } });
    expect(shared(null)).toEqual({});
  });
  it('la que no llega se vuelve a pedir, y si no hay caso no deja el icono roto', () => {
    const asked: string[] = [], style = { visibility: '' };
    const img = { get src() { return 'a.webp'; }, set src(v) { asked.push(v); }, isConnected: true, style } as unknown as Shot;
    const waits: number[] = [], retry = imageRetry((run, ms) => { waits.push(ms); run(); });
    for (let i = 0; i < WAITS.length; i++) retry.failed(img);
    expect([asked.length, waits, style.visibility]).toEqual([3, WAITS, '']);
    retry.failed(img);
    expect([asked.length, style.visibility]).toEqual([3, 'hidden']);
    retry.arrived(img);
    expect(style.visibility).toBe('');
  });
});

it('las figuras publicadas son las dibujadas: si falla, corre `npm run figures`', () => {
  const dir = new URL('../public/figuras/', import.meta.url), files = { ...FIGURES, partes: SHEET };
  expect(readdirSync(dir).toSorted()).toEqual(Object.keys(files).map((f) => `${f}.svg`).toSorted());
  const ids = [...SHEET.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  expect(ids.toSorted()).toEqual(Object.entries(PARTS).flatMap(([piece, parts]) => parts.flatMap((p) => [...(p.faces ? [`${piece}-${p.id}`] : []), ...(p.lit ? [`${piece}-${p.id}-lit`] : [])])).toSorted());
  for (const [name, svg] of Object.entries(files)) expect(readFileSync(new URL(`${name}.svg`, dir), 'utf8'), name).toBe(svg);
});

it('ninguna imagen frena el paso de una página a otra: van con `Img`, con `onLoad` o esperan a estar cerca', () => {
  const src = join(import.meta.dirname, '../src');
  // El encabezado y el pie no cambian de una página a otra
  const files = ['components/site', 'app/(site)'].flatMap((dir) => readdirSync(join(src, dir), { recursive: true, encoding: 'utf8' }).map((f) => join(src, dir, f))).filter((f) => f.endsWith('.tsx') && !/(header|footer)\.tsx$/.test(f));
  expect(files.flatMap((f) => (readFileSync(f, 'utf8').match(/<img\b.*/g) ?? []).filter((tag) => !/loading="lazy"|onLoad=/.test(tag)).map((tag) => `${f.slice(src.length)}: ${tag.slice(0, 90)}`))).toEqual([]);
});

it('la página pública no descarga las validaciones: zod pesa más que ella', () => {
  const src = join(import.meta.dirname, '../src'), code = (file: string) => readFileSync(file, 'utf8');
  const find = (from: string, to: string) => { const at = to.startsWith('@/') ? join(src, to.slice(2)) : resolve(dirname(from), to); return ['.ts', '.tsx', '/index.ts', '/index.tsx'].map((end) => at + end).find(existsSync); };
  const start = ['components/site', 'app/(site)'].flatMap((dir) => readdirSync(join(src, dir), { recursive: true, encoding: 'utf8' }).map((f) => join(src, dir, f))).filter((f) => /\.tsx?$/.test(f) && code(f).startsWith("'use client'"));
  const seen = new Set(start), heavy: string[] = [];
  // Un `Set` sigue entregando lo que se le agrega mientras se recorre
  for (const file of seen) for (const [line, to] of code(file).matchAll(/^(?:import|export)\b(?! type)[^;]*?from '([^']+)'/gm)) {
    if (to === '@athenea/contracts' || to === 'zod') heavy.push(`${file.slice(src.length)}: ${line}`);
    else if (/^[@.]\/|^\.\./.test(to!)) { const next = find(file, to!); if (next) seen.add(next); }
  }
  expect(heavy).toEqual([]);
  expect([start.length > 20, seen.size > start.length]).toEqual([true, true]);
});

describe('las direcciones del catálogo', () => {
  it('cada orden y cada página tienen la suya; solo una búsqueda lleva ?', () => {
    expect([listingUrl({}), listingUrl({ page: 2 }), listingUrl({ sort: 'price_asc' }), listingUrl({ category: 'juegos', sort: 'newest', page: 3 })])
      .toEqual(['/catalogo', '/catalogo/recomendados/2', '/catalogo/menor-precio/1', '/categoria/juegos/nuevos/3']);
    expect(listingUrl({ q: 'free fire', category: 'juegos', sort: 'name', page: 2 })).toBe('/buscar?q=free+fire&en=juegos&orden=nombre&pagina=2');
  });
  it('se leen de vuelta, y lo inventado no es una página', () => {
    for (const sort of Object.keys(SORTS) as Sort[]) expect(sortFrom(SORTS[sort].slug)).toBe(sort);
    expect([sortFrom('otro'), sortFrom('price_asc'), pageFrom('3'), pageFrom('2084')]).toEqual([undefined, undefined, 3, 2084]);
    for (const odd of ['0', '-1', '01', '2x', '99999', '', '1.5']) expect(pageFrom(odd), odd).toBeNull();
  });
  it('la fila de páginas no salta de ancho ni repite la primera o la última', () => {
    expect([1, 2, 5, 407, 408].map((n) => pagesNear(n, 408))).toEqual([[2, 3, 4], [2, 3, 4], [4, 5, 6], [405, 406, 407], [405, 406, 407]]);
    expect([2, 3, 4].map((n) => pagesNear(1, n))).toEqual([[], [2], [2, 3]]);
  });
});
