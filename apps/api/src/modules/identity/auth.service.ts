import { ForbiddenException, HttpException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { ChangePasswordInput, LoginInput, ResetPasswordInput, SessionUser } from '@athenea/contracts';
import type { Redis } from 'ioredis';
import type { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { REDIS } from '../../platform/cache.service.js';
import { PrismaService } from '../../platform/prisma.service.js';
import { sha256 } from '../../platform/text.js';
import { newToken } from './access-link.js';
import type { GoogleAccount } from './google.js';
import { hashPassword, verifyPassword } from './password.js';

export const SESSION_DAYS = 30;
const MAX_FAILURES = 10;
const LOCK_SECONDS = 900;
const days = (n: number) => new Date(Date.now() + n * 86_400_000);
const PUBLIC_USER = { id: true, name: true, email: true, googleEmail: true } as const;
const asUser = ({ id, name, email, googleEmail }: { id: string; name: string; email: string; googleEmail: string | null }): SessionUser => ({ id, name, email, google: googleEmail });

@Injectable()
export class AuthService {
  constructor(
    private readonly db: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async login({ email, password }: z.output<typeof LoginInput>) {
    // Freno por cuenta, además del límite por IP: cubre ataques repartidos entre muchas IP
    const lockKey = `login:${sha256(email)}`;
    if (Number(await this.redis.get(lockKey).catch(() => 0)) >= MAX_FAILURES) {
      throw new HttpException('Demasiados intentos. Espera 15 minutos.', 429);
    }
    const user = await this.db.user.findUnique({ where: { email } });
    if (!(await verifyPassword(user?.passwordHash, password)) || !user) {
      await this.redis.multi().incr(lockKey).expire(lockKey, LOCK_SECONDS).exec().catch(() => undefined);
      throw new UnauthorizedException('Correo o contraseña incorrectos');
    }
    if (user.status !== 'ACTIVE') throw new ForbiddenException('Cuenta suspendida');
    await this.redis.del(lockKey).catch(() => undefined);
    return { user: asUser(user), token: await this.openSession(user.id) };
  }

  async resolve(token: string): Promise<SessionUser | undefined> {
    const session = await this.db.session.findUnique({
      where: { tokenHash: sha256(token) },
      select: { expiresAt: true, user: { select: { ...PUBLIC_USER, status: true } } },
    });
    if (!session || session.expiresAt <= new Date() || session.user.status !== 'ACTIVE') return undefined;
    return asUser(session.user);
  }

  /** Entra quien ya tiene la cuenta; aquí nunca se crea una. La primera vez basta con que sea el mismo correo, si Google responde por él. */
  async loginWithGoogle({ id, email, sure }: GoogleAccount): Promise<string | undefined> {
    const user = await this.db.user.findUnique({ where: { googleId: id } }) ?? (sure ? await this.db.user.findFirst({ where: { email, googleId: null } }) : null);
    if (user?.status !== 'ACTIVE') return undefined;
    if (user.googleId !== id || user.googleEmail !== email) await this.linkGoogle(user.id, { id, email });
    return this.openSession(user.id);
  }
  async linkGoogle(userId: string, account: Pick<GoogleAccount, 'id' | 'email'> | null) {
    await this.db.user.update({ where: { id: userId }, data: { googleId: account?.id ?? null, googleEmail: account?.email ?? null } });
  }

  async logout(token: string) {
    await this.db.session.deleteMany({ where: { tokenHash: sha256(token) } });
  }

  async changePassword(userId: string, input: z.output<typeof ChangePasswordInput>) {
    const user = await this.db.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await verifyPassword(user.passwordHash, input.current))) throw new UnauthorizedException('La contraseña actual no coincide');
    await this.setPassword(this.db, userId, input.password);
    return this.openSession(userId);
  }

  async resetPassword({ token, password }: z.output<typeof ResetPasswordInput>) {
    await this.db.$transaction(async (tx) => {
      // Borrar y leer en un paso: el enlace sirve una sola vez aunque lleguen dos peticiones a la vez
      const reset = await tx.passwordReset.delete({ where: { tokenHash: sha256(token) } }).catch(() => null);
      if (!reset || reset.expiresAt <= new Date()) throw new UnauthorizedException('El enlace no es válido o ya venció');
      await this.setPassword(tx, reset.userId, password);
    });
  }

  private async openSession(userId: string) {
    const token = newToken();
    await this.db.session.deleteMany({ where: { userId, expiresAt: { lte: new Date() } } });
    await this.db.session.create({ data: { tokenHash: sha256(token), userId, expiresAt: days(SESSION_DAYS) } });
    return token;
  }

  /** Cambiar la contraseña cierra todas las sesiones abiertas. */
  private async setPassword(tx: Prisma.TransactionClient, userId: string, password: string) {
    await tx.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(password) } });
    await tx.session.deleteMany({ where: { userId } });
  }
}
