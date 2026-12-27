import { globSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/** Lo que mantiene modular al monolito: un módulo solo usa a otro por su index.ts, y sin ciclos. */
const files = globSync('src/modules/**/*.ts');
const imports = files.flatMap((file) => {
  const from = file.split('/')[2]!;
  return [...readFileSync(file, 'utf8').matchAll(/from '(?:\.\.\/)+(?:modules\/)?([a-z]+)\/([^']+)'/g)]
    .filter(([, to]) => to !== 'platform' && to !== 'generated' && to !== from)
    .map(([, to, path]) => ({ file, from, to: to!, path: path! }));
});

it('nadie entra a los archivos internos de otro módulo', () => {
  expect(imports.length).toBeGreaterThan(5);
  expect(imports.filter((i) => i.path !== 'index.js')).toEqual([]);
});
it('no hay dependencias circulares entre módulos', () => {
  const graph = Map.groupBy(imports, (i) => i.from);
  const visit = (name: string, trail: string[]): void => {
    expect(trail, [...trail, name].join(' -> ')).not.toContain(name);
    for (const to of new Set(graph.get(name)?.map((i) => i.to))) visit(to, [...trail, name]);
  };
  for (const name of graph.keys()) visit(name, []);
});
it('la plataforma no conoce a los módulos', () => {
  expect(globSync('src/platform/*.ts').filter((f) => readFileSync(f, 'utf8').includes('/modules/'))).toEqual([]);
});
