import { randomBytes } from 'node:crypto';
import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { readPreferences, type Role, type LoginInput, type NewCodeInput, type Preferences, type ProfileInput, type SessionUser } from '@athenea/contracts';
import type { z } from 'zod';
import { LiveBus } from '../../platform/live-bus.js';
import { PrismaService } from '../../platform/prisma.service.js';
import { sha256 } from '../../platform/text.js';
import { giveCode, looksRight, matches, startOf } from './access-code.js';

export const SESSION_DAYS = 30;
const days = (n: number) => new Date(Date.now() + n * 86_400_000);
const PUBLIC_USER = { id: true, role: true, color: true, name: true, photoAt: true, createdAt: true, preferences: true } as const;
const asUser = ({ id, role, color, name, photoAt, createdAt, preferences }: { id: string; role: Role; color: number; name: string; photoAt: Date | null; createdAt: Date; preferences: unknown }): SessionUser =>
  ({ id, role, color, name, photo: photoAt && `/auth/photo?v=${photoAt.getTime()}`, since: createdAt.toISOString(), preferences: readPreferences(preferences) });

@Injectable()
export class AuthService {
  constructor(private readonly db: PrismaService, private readonly live: LiveBus) {}

  async login({ code }: z.output<typeof LoginInput>) {
    // Los cuatro primeros signos dicen de quién es: se comprueba uno, haya las personas que haya. Un código anterior a eso no los tiene anotados
    const known = looksRight(code) ? await this.db.user.findMany({ where: { status: 'ACTIVE', OR: [{ codeStart: startOf(code) }, { codeStart: null }] }, orderBy: { codeStart: { sort: 'asc', nulls: 'last' } } }) : [];
    let user: (typeof known)[number] | undefined;
    for (const one of known) if (await matches(one.passwordHash, code)) { user = one; break; }
    if (!user) throw new UnauthorizedException('Código incorrecto');
    if (!user.codeStart) await this.db.user.updateMany({ where: { id: user.id }, data: { codeStart: startOf(code) } }).catch(() => undefined);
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
    const code = await giveCode(this.db, userId), token = await this.openSession(userId);
    this.live.emit({ t: 'kick', userId });
    return { code, token };
  }

  private async openSession(userId: string) {
    const token = randomBytes(32).toString('base64url');
    await this.db.session.deleteMany({ where: { userId, expiresAt: { lte: new Date() } } });
    await this.db.session.create({ data: { tokenHash: sha256(token), userId, expiresAt: days(SESSION_DAYS) } });
    return token;
  }
}
