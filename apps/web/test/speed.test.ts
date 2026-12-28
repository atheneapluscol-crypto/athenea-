import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FIGURES } from '../figures/figures';
import { imageRetry, WAITS, type Shot } from '../src/lib/image-retry';
import { listingUrl, pageFrom, SORTS, sortFrom, type Sort } from '../src/lib/listing-url';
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
  const dir = new URL('../public/figuras/', import.meta.url);
  expect(readdirSync(dir).toSorted()).toEqual(Object.keys(FIGURES).map((f) => `${f}.svg`).toSorted());
  for (const [name, svg] of Object.entries(FIGURES)) expect(readFileSync(new URL(`${name}.svg`, dir), 'utf8'), name).toBe(svg);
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
});
