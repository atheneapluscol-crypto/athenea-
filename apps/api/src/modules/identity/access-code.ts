import { randomInt } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';
import type { PrismaService } from '../../platform/prisma.service.js';

/** Sin 0, 1, I, L, O ni U, que se confunden al leerlos o dictarlos. */
const SIGNS = '23456789ABCDEFGHJKMNPQRSTVWXYZ', LENGTH = 12;
const SHAPE = new RegExp(`^[${SIGNS}]{${LENGTH}}$`);
// Parámetros OWASP para argon2id (19 MiB, 2 pasadas)
export const hashCode = (code: string) => hash(code, { memoryCost: 19_456, timeCost: 2, parallelism: 1 });
/** Lo que no tiene la forma de un código se descarta sin gastar procesador. */
export const matches = async (stored: string | undefined, code: string) => stored !== undefined && SHAPE.test(code) && verify(stored, code).catch(() => false);

/**
 * El panel es de una sola persona y se entra con un único código. Lo inventa el sistema, no una persona: son 30^12
 * combinaciones, y por eso basta con limitar los intentos por IP, sin bloquear la cuenta. Un bloqueo dejaría que
 * cualquiera le cerrara la puerta al dueño equivocándose a propósito.
 * Da uno nuevo, que solo se ve aquí: el anterior deja de servir y se cierran las sesiones. Crea la cuenta si no la hay.
 */
export async function giveCode(db: PrismaService) {
  const code = Array.from({ length: LENGTH }, () => SIGNS[randomInt(SIGNS.length)]).join(''), passwordHash = await hashCode(code);
  const { id } = await db.user.findFirst({ orderBy: { createdAt: 'asc' }, select: { id: true } }) ?? await db.user.create({ data: { email: 'dueno', name: 'Administrador', passwordHash } });
  await db.$transaction([db.user.update({ where: { id }, data: { passwordHash } }), db.session.deleteMany({ where: { userId: id } })]);
  return code.replace(/.{4}(?=.)/g, '$&-');
}
