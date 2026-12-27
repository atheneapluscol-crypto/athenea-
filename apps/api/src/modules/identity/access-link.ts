import { randomBytes } from 'node:crypto';
import type { PrismaService } from '../../platform/prisma.service.js';
import { sha256 } from '../../platform/text.js';
import { hashPassword } from './password.js';

const HOURS = 24;
export const newToken = () => randomBytes(32).toString('base64url');

/** El panel es de una sola persona. Da el enlace de un solo uso con el que define su contraseña, y crea su cuenta si aún no hay ninguna. */
export async function accessLink(db: PrismaService, email: string) {
  const accounts = await db.user.findMany({ select: { id: true, email: true } });
  const found = accounts.find((a) => a.email === email);
  if (!found && accounts.length) throw new Error(`El panel ya tiene cuenta (${accounts.map((a) => a.email).join(', ')}) y es de una sola persona`);
  const { id } = found ?? await db.user.create({ data: { email, name: 'Administrador', passwordHash: await hashPassword(newToken()) } });
  const token = newToken();
  await db.$transaction([
    db.passwordReset.deleteMany({ where: { userId: id } }),
    db.passwordReset.create({ data: { tokenHash: sha256(token), userId: id, expiresAt: new Date(Date.now() + HOURS * 3_600_000) } }),
  ]);
  return token;
}
