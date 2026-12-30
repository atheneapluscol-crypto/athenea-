import { randomInt } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';
import type { Tx } from '../../platform/prisma.service.js';

/** Sin 0, 1, I, L, O ni U, que se confunden al leerlos o dictarlos. */
const SIGNS = '23456789ABCDEFGHJKMNPQRSTVWXYZ', LENGTH = 12, START = 4;
const SHAPE = new RegExp(`^[${SIGNS}]{${LENGTH}}$`);
/** Colores de cursor que tiene la web (globals.css). */
export const COLORS = 10;
// Parámetros OWASP para argon2id (19 MiB, 2 pasadas)
export const hashCode = (code: string) => hash(code, { memoryCost: 19_456, timeCost: 2, parallelism: 1 });
export const startOf = (code: string) => code.slice(0, START);
/** Lo que no tiene la forma de un código se descarta sin gastar procesador ni preguntarle a la base. */
export const looksRight = (code: string) => SHAPE.test(code);
export const matches = async (stored: string, code: string) => looksRight(code) && verify(stored, code).catch(() => false);

/**
 * Cada persona entra con un único código. Lo inventa el sistema, no una persona: son 30^12 combinaciones, y por eso basta
 * con limitar los intentos por IP, sin bloquear la cuenta. Un bloqueo dejaría que cualquiera le cerrara la puerta al dueño
 * equivocándose a propósito.
 * Da uno nuevo, que solo se ve aquí: el anterior deja de servir y se cierran las sesiones. Va en una transacción, junto con lo
 * que dependa de él: si algo falla, sigue sirviendo el que la persona conoce.
 */
export async function giveCode(tx: Tx, id: string) {
  let code: string;
  do code = Array.from({ length: LENGTH }, () => SIGNS[randomInt(SIGNS.length)]).join('');
  while (await tx.user.count({ where: { codeStart: startOf(code) } }));
  await tx.user.update({ where: { id }, data: { codeStart: startOf(code), passwordHash: await hashCode(code) } });
  await tx.session.deleteMany({ where: { userId: id } });
  return code.replace(/.{4}(?=.)/g, '$&-');
}

/** Crea a alguien, todavía sin código: hasta que se le dé uno no puede entrar. */
export async function addPerson(db: Tx, name: string, role: 'OWNER' | 'DEVELOPER' | 'MEMBER' = 'MEMBER') {
  const used = new Set((await db.user.findMany({ select: { color: true } })).map((u) => u.color));
  // Mientras alcancen, dos personas no comparten color
  const free = Array.from({ length: COLORS }, (_, i) => i).find((i) => !used.has(i)) ?? used.size % COLORS;
  return db.user.create({ data: { name, role, color: free, passwordHash: '' } });
}
