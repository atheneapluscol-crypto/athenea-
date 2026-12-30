import { Body, ConflictException, Controller, Delete, Get, HttpCode, Injectable, Module, Param, Post, Put } from '@nestjs/common';
import { TaskInput } from '@athenea/contracts';
import type { z } from 'zod';
import { Access, uuid, zod } from '../../platform/http.js';
import { PrismaService, type Tx } from '../../platform/prisma.service.js';

const DAY_MS = 86_400_000, DONE_DAYS = 120, LIMIT = 500;
const select = { id: true, title: true, day: true, time: true, done: true };

/** Los pendientes en el calendario del panel. */
@Injectable()
export class TasksService {
  constructor(private readonly db: PrismaService) {}
  /** Todo lo que falta, por viejo que sea; de lo hecho, solo los últimos meses. */
  async list() {
    const since = new Date(Date.now() - DONE_DAYS * DAY_MS).toISOString().slice(0, 10), order = { take: LIMIT, select };
    const [open, done] = await Promise.all([
      this.db.task.findMany({ where: { done: false }, orderBy: [{ day: 'asc' }, { id: 'asc' }], ...order }),
      this.db.task.findMany({ where: { done: true, day: { gte: since } }, orderBy: [{ day: 'desc' }, { id: 'desc' }], ...order }),
    ]);
    return [...open, ...done];
  }
  /** Con un tope: los que pasaran de ahí no saldrían en la lista, y quedarían olvidados. */
  create(data: z.output<typeof TaskInput>) {
    return this.withRoom(data.done, (tx) => tx.task.create({ data, select }));
  }
  /** Volver a dejar pendiente uno ya hecho también ocupa lugar. */
  update(id: string, data: z.output<typeof TaskInput>) { return this.withRoom(data.done, (tx) => tx.task.update({ where: { id }, data, select }), id); }
  private withRoom<T>(done: boolean, run: (tx: Tx) => Promise<T>, id?: string): Promise<T> {
    return this.db.$transaction(async (tx) => {
      // De a una: dos a la vez pasarían el tope
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(4203)`;
      if (!done && await tx.task.count({ where: { done: false, id: { not: id } } }) >= LIMIT) throw new ConflictException(`Ya hay ${LIMIT} pendientes. Marca como hechos los que terminaste`);
      return run(tx);
    });
  }
  async remove(id: string) { await this.db.task.delete({ where: { id } }); }
}

@Controller('admin/tasks') @Access('admin')
class TasksController {
  constructor(private readonly tasks: TasksService) {}
  @Get() list() { return this.tasks.list(); }
  @Post() create(@Body(zod(TaskInput)) body: z.output<typeof TaskInput>) { return this.tasks.create(body); }
  @Put(':id') update(@Param('id', uuid) id: string, @Body(zod(TaskInput)) body: z.output<typeof TaskInput>) { return this.tasks.update(id, body); }
  @Delete(':id') @HttpCode(204) remove(@Param('id', uuid) id: string) { return this.tasks.remove(id); }
}

@Module({ controllers: [TasksController], providers: [TasksService] })
export class TasksModule {}
