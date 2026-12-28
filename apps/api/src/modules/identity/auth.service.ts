import { randomBytes } from 'node:crypto';
import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { readPreferences, type LoginInput, type NewCodeInput, type Preferences, type ProfileInput, type SessionUser } from '@athenea/contracts';
import type { z } from 'zod';
import { PrismaService } from '../../platform/prisma.service.js';
import { sha256 } from '../../platform/text.js';
import { giveCode, matches } from './access-code.js';

export const SESSION_DAYS = 30;
const days = (n: number) => new Date(Date.now() + n * 86_400_000);
const PUBLIC_USER = { id: true, name: true, photoAt: true, createdAt: true, preferences: true } as const;
const asUser = ({ id, name, photoAt, createdAt, preferences }: { id: string; name: string; photoAt: Date | null; createdAt: Date; preferences: unknown }): SessionUser =>
  ({ id, name, photo: photoAt && `/auth/photo?v=${photoAt.getTime()}`, since: createdAt.toISOString(), preferences: readPreferences(preferences) });

@Injectable()
export class AuthService {
  constructor(private readonly db: PrismaService) {}

  async login({ code }: z.output<typeof LoginInput>) {
    const user = await this.db.user.findFirst({ orderBy: { createdAt: 'asc' } });
    if (!(await matches(user?.passwordHash, code)) || user?.status !== 'ACTIVE') throw new UnauthorizedException('Código incorrecto');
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

  async saveProfile(userId: string, { name }: z.output<typeof ProfileInput>) { return asUser(await this.db.user.update({ where: { id: userId }, data: { name } })); }
  async savePreferences(userId: string, preferences: Preferences) {
    return asUser(await this.db.user.update({ where: { id: userId }, data: { preferences } }));
  }
  /** null la quita. */
  async savePhoto(userId: string, image: string | null) {
    const photo = image === null ? null : Buffer.from(image, 'base64');
    if (photo && !(photo[0] === 0xff && photo[1] === 0xd8 && photo[2] === 0xff)) throw new BadRequestException('Usa una foto JPG');
    return asUser(await this.db.user.update({ where: { id: userId }, data: { photo, photoAt: photo && new Date() } }));
  }
  async photo(userId: string) { return (await this.db.user.findUniqueOrThrow({ where: { id: userId }, select: { photo: true } })).photo; }

  async logout(token: string) {
    await this.db.session.deleteMany({ where: { tokenHash: sha256(token) } });
  }

  /** Pide el actual: una sesión ajena abierta no alcanza para quedarse con el panel. */
  async newCode(userId: string, { current }: z.output<typeof NewCodeInput>) {
    const user = await this.db.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await matches(user.passwordHash, current))) throw new UnauthorizedException('Ese no es el código actual');
    return { code: await giveCode(this.db), token: await this.openSession(userId) };
  }

  private async openSession(userId: string) {
    const token = randomBytes(32).toString('base64url');
    await this.db.session.deleteMany({ where: { userId, expiresAt: { lte: new Date() } } });
    await this.db.session.create({ data: { tokenHash: sha256(token), userId, expiresAt: days(SESSION_DAYS) } });
    return token;
  }
}
