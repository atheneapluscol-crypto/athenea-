import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FIGURES, PARTS, type Piece } from '../figures/figures';
import { isApple, isInside } from '../src/lib/app';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15', MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';
const file = (path: string) => new URL(`../public${path}`, import.meta.url);

describe('la página como app', () => {
  it('sabe dónde se instala a mano', () => {
    expect([isApple(IPHONE, 5), isApple(MAC, 5), isApple(MAC, 0), isApple('Mozilla/5.0 (Linux; Android 15) Chrome/143', 5)]).toEqual([true, true, false, false]);
    expect([isInside(`${IPHONE} Mobile/15E148 Instagram 350.0`), isInside(`${IPHONE} [FBAN/FBIOS]`), isInside(`${IPHONE} Version/18.5 Safari/604.1`)]).toEqual([true, true, false]);
  });
  it('todo lo que nombran el manifiesto y sw.js existe', () => {
    const app = JSON.parse(readFileSync(file('/manifest.webmanifest'), 'utf8')) as Record<'icons' | 'screenshots' | 'shortcuts', { src: string; icons: { src: string }[] }[]>;
    const named = [...app.icons, ...app.screenshots, ...app.shortcuts.flatMap((s) => s.icons)].map((i) => i.src);
    named.push(/OFFLINE = '([^']+)'/.exec(readFileSync(file('/sw.js'), 'utf8'))![1]!);
    expect(named.filter((src) => !existsSync(file(src)))).toEqual([]);
  });
});

it('cada parte que la página mueve está en el archivo de su figura', () => {
  const lost = Object.entries(PARTS).flatMap(([piece, parts]) => parts!.flatMap(({ id, faces, lit }) => [faces && id, lit && `${id}-lit`].filter((name) => name && !FIGURES[piece as Piece].includes(`<g id="${name}"`)).map((name) => `${piece}: ${String(name)}`)));
  expect(lost).toEqual([]);
  expect(Object.keys(PARTS).length).toBeGreaterThan(15);
});
