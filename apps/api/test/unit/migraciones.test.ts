import { globSync, readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { expect, it } from 'vitest';

/**
 * Mientras se publica, y si hay que devolverse, la versión anterior trabaja con la base nueva. Una migración que quita o
 * cambia algo que ella usa la tumbaría: primero se publica el código que ya no lo usa, y en otra versión se quita.
 */
const RISKY = /\bDROP\s+(TABLE|COLUMN|TYPE)\b|\bRENAME\b|\bALTER\s+COLUMN\s+\S+\s+(SET\s+DATA\s+)?TYPE\b|\bSET\s+NOT\s+NULL\b|\bADD\s+COLUMN\s+(?![^,;]*\bDEFAULT\b)[^,;]*\bNOT\s+NULL\b|\bTRUNCATE\b/i;
const FIRST = '0011';
export const dangers = (sql: string) => (/^--\s*seguro:\s*\S/im.test(sql) ? [] : sql.replace(/--.*$/gm, '').split(';').map((s) => s.trim()).filter((s) => RISKY.test(s)));

it('ninguna migración nueva le quita el piso a la versión que está atendiendo', () => {
  const files = globSync('prisma/migrations/*/migration.sql').sort();
  expect(files.length).toBeGreaterThan(9);
  const bad = files.filter((f) => basename(dirname(f)) >= FIRST).flatMap((f) => dangers(readFileSync(f, 'utf8')).map((sql) => `${f}: ${sql}`));
  expect(bad, 'Si ya nada publicado lo usa, explícalo en la migración con un comentario "-- seguro: por qué"').toEqual([]);
});

it('reconoce lo que rompe y deja pasar lo que solo agrega', () => {
  for (const sql of ['ALTER TABLE "a" DROP COLUMN "b"', 'DROP TABLE a', 'ALTER TABLE a RENAME TO b', 'ALTER TABLE a ALTER COLUMN b SET DATA TYPE int', 'ALTER TABLE a ALTER COLUMN b SET NOT NULL', 'ALTER TABLE a ADD COLUMN b text NOT NULL']) expect(dangers(sql), sql).toHaveLength(1);
  for (const sql of ['ALTER TABLE a ADD COLUMN b text', "ALTER TABLE a ADD COLUMN b text NOT NULL DEFAULT ''", 'CREATE TABLE a (b text NOT NULL)', 'CREATE INDEX i ON a (b)', '-- DROP TABLE a', '-- seguro: nadie la usa desde la 0010\nDROP TABLE a']) expect(dangers(sql), sql).toEqual([]);
});
