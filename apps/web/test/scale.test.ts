import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = join(import.meta.dirname, '../src');
const files = [join(src, 'components/site'), join(src, 'app/(site)')].flatMap((dir) => readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx')).map((f) => ({ name: f, code: readFileSync(join(dir, f), 'utf8') })));
/** Cada cosa que se salga de la regla, con su archivo. */
const strays = (pattern: RegExp, fits: (found: RegExpMatchArray) => boolean = () => false) => files.flatMap(({ name, code }) => [...code.matchAll(pattern)].filter((m) => !fits(m)).map((m) => `${name}: ${m[0]}`));

describe('letra e iconos del sitio público', () => {
  it('revisa las piezas del sitio', () => expect(files.length).toBeGreaterThan(20));

  it('ningún componente inventa un tamaño de letra, un interlineado de título ni un espaciado', () => {
    expect(strays(/\btext-\[(?:\d|\.|clamp|min|max|calc)[^\]]*\]/g)).toEqual([]);
    expect(strays(/\btracking-\[[^\]]*\]/g)).toEqual([]);
    expect(strays(/\bfont-display\b[^"'`]*\bleading-/g)).toEqual([]);
  });

  it('solo se usan los escalones de la escala, no los del panel', () => {
    expect(strays(/\btext-(?:xs|lg|xl|\dxl)\b/g)).toEqual([]);
  });

  it('los iconos van en tres tamaños: 16 junto a la letra pequeña, 20 junto a la demás y 24 cuando van solos', () => {
    expect(strays(/<Icon\w*\b[^>]*?\bsize=\{(\d+)\}/g, (m) => ['16', '20', '24'].includes(m[1]!))).toEqual([]);
    expect(strays(/<Icon\w*\b(?![^>]*?\bsize=)[^>]*>/g)).toEqual([]);
  });
});
