import { randomBytes } from 'node:crypto';
import { ForbiddenException, HttpException, Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { ChangePasswordInput, LoginInput, ResetPasswordInput, SessionUser, UserInput, UserPatch } from '@athenea/contracts';
import type { Redis } from 'ioredis';
import type { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { REDIS } from '../../platform/cache.service.js';
import { PrismaService } from '../../platform/prisma.service.js';
import { sha256 } from '../../platform/text.js';
import { hashPassword, verifyPassword } from './password.js';

export const SESSION_DAYS = 30;
const RESET_HOURS = 24;
const MAX_FAILURES = 10;
const LOCK_SECONDS = 900;
const days = (n: number) => new Date(Date.now() + n * 86_400_000);
const newToken = () => randomBytes(32).toString('base64url');
const PUBLIC_USER = { id: true, name: true, email: true } as const;
const ADMIN_USER = { ...PUBLIC_USER, status: true, createdAt: true } as const;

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
    const { id, name } = user;
    return { user: { id, name, email } satisfies SessionUser, token: await this.openSession(id) };
  }

  async resolve(token: string): Promise<SessionUser | undefined> {
    const session = await this.db.session.findUnique({
      where: { tokenHash: sha256(token) },
      select: { expiresAt: true, user: { select: { ...PUBLIC_USER, status: true } } },
    });
    if (!session || session.expiresAt <= new Date() || session.user.status !== 'ACTIVE') return undefined;
    const { status: _, ...user } = session.user;
    return user;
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

  // ---- Administración ----
  listUsers() { return this.db.user.findMany({ select: ADMIN_USER, orderBy: { createdAt: 'asc' } }); }

  /** La persona define su propia contraseña con el enlace; nadie más la conoce. */
  async createUser(input: z.output<typeof UserInput>) {
    const user = await this.db.user.create({ data: { ...input, passwordHash: await hashPassword(newToken()) }, select: ADMIN_USER });
    return { user, ...(await this.createReset(user.id)) };
  }

  async updateUser(actorId: string, id: string, patch: z.output<typeof UserPatch>) {
    if (actorId === id) throw new ForbiddenException('No puedes suspender tu propia cuenta');
    return this.db.$transaction(async (tx) => {
      const user = await tx.user.update({ where: { id }, data: patch, select: ADMIN_USER });
      if (user.status === 'SUSPENDED') await tx.session.deleteMany({ where: { userId: id } });
      return user;
    });
  }

  /** Enlace de un solo uso para definir contraseña; se envía por WhatsApp. */
  async createReset(userId: string) {
    if (!(await this.db.user.findUnique({ where: { id: userId }, select: { id: true } }))) throw new NotFoundException('No encontrado');
    const token = newToken();
    const expiresAt = new Date(Date.now() + RESET_HOURS * 3_600_000);
    await this.db.$transaction([
      this.db.passwordReset.deleteMany({ where: { userId } }),
      this.db.passwordReset.create({ data: { tokenHash: sha256(token), userId, expiresAt } }),
    ]);
    return { token, expiresAt };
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
