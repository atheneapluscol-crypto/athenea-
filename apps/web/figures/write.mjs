import { mkdirSync, writeFileSync } from 'node:fs';
import { FIGURES, SHEET } from './figures.ts';

const dir = new URL('../public/figuras/', import.meta.url);
mkdirSync(dir, { recursive: true });
for (const [name, svg] of Object.entries({ ...FIGURES, partes: SHEET })) writeFileSync(new URL(`${name}.svg`, dir), svg);
