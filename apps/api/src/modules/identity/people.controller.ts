import { Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, Post, Res } from '@nestjs/common';
import { PersonInput, type Person, type SessionUser } from '@athenea/contracts';
import type { FastifyReply } from 'fastify';
import type { z } from 'zod';
import { Access, CurrentUser, uuid, zod } from '../../platform/http.js';
import { LiveBus } from '../../platform/live-bus.js';
import { PrismaService, type Tx } from '../../platform/prisma.service.js';
import { addPerson, giveCode } from './access-code.js';

/** Con más, algo anda mal: es el equipo de una empresa, no un registro abierto. */
const MOST = 50;
const COLUMNS = { id: true, name: true, role: true, color: true, photoAt: true, createdAt: true, codeStart: true } as const;
type Row = Pick<Person, 'id' | 'name' | 'role' | 'color' | 'codeStart'> & { photoAt: Date | null; createdAt: Date };
export const photoPath = (id: string, at: Date | null) => at && `/admin/people/${id}/photo?v=${at.getTime()}`;
const asPerson = ({ photoAt, createdAt, ...row }: Row): Person => ({ ...row, photo: photoPath(row.id, photoAt), since: createdAt.toISOString() });

/** Quiénes entran al panel. Los ve todo el equipo; solo el dueño y quien desarrolla los crean y los quitan. */
@Controller('admin/people') @Access('admin')
export class PeopleController {
  constructor(private readonly db: PrismaService, private readonly live: LiveBus) {}

  /** Cómo empieza cada código solo le sirve a quien los da. */
  @Get() async list(@CurrentUser() { role }: SessionUser) {
    const people = await this.db.user.findMany({ select: COLUMNS, orderBy: [{ role: 'asc' }, { createdAt: 'asc' }] });
    return people.map((p) => asPerson(role === 'MEMBER' ? { ...p, codeStart: null } : p));
  }

  @Get(':id/photo')
  async photo(@Param('id', uuid) id: string, @Res({ passthrough: true }) res: FastifyReply) {
    const photo = (await this.db.user.findUnique({ where: { id }, select: { photo: true } }))?.photo;
    if (!photo) throw new NotFoundException('Sin foto');
    void res.header('cache-control', 'private, max-age=31536000, immutable').type('image/jpeg');
    return Buffer.from(photo);
  }

  /** El código solo se ve en esta respuesta. */
  @Post() @Access('owner')
  async create(@Body(zod(PersonInput)) { name }: z.output<typeof PersonInput>) {
    return this.withCode(async (tx) => {
      // De a una: dos a la vez se saltarían el tope, o quedarían del mismo color
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(4202)`;
      if (await tx.user.count() >= MOST) throw new ConflictException(`Ya hay ${MOST} personas. Quita a quien ya no trabaje aquí`);
      return (await addPerson(tx, name)).id;
    });
  }

  @Post(':id/code') @HttpCode(200) @Access('owner')
  async code(@Param('id', uuid) id: string) { await this.member(id); return this.withCode(async () => id); }

  @Delete(':id') @HttpCode(204) @Access('owner')
  async remove(@Param('id', uuid) id: string) {
    await this.member(id);
    await this.db.user.delete({ where: { id } });
    this.live.emit({ t: 'kick', userId: id });
  }

  private async withCode(who: (tx: Tx) => Promise<string>) {
    const { id, code } = await this.db.$transaction(async (tx) => { const id = await who(tx); return { id, code: await giveCode(tx, id) }; });
    this.live.emit({ t: 'kick', userId: id });
    return { code, person: asPerson(await this.db.user.findUniqueOrThrow({ where: { id }, select: COLUMNS })) };
  }
  /** El dueño y quien desarrolla cambian el suyo en Perfil, y nadie los puede quitar. */
  private async member(id: string) {
    const user = await this.db.user.findUnique({ where: { id }, select: { role: true } });
    if (!user) throw new NotFoundException('Esa persona ya no está');
    if (user.role !== 'MEMBER') throw new ForbiddenException('Ese código solo lo cambia su dueño, desde su Perfil');
  }
}
