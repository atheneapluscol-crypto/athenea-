import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../platform/prisma.service.js';
import { pathKey } from '../../platform/text.js';
import { CatalogWriteService, type BulkColumns, type BulkProduct } from '../catalog/index.js';
import { inThread, type Reading } from './sheets.js';

export const IMPORT_QUEUE = 'catalog-import';
const QUEUE_TIMEOUT_MS = 3000;
const asJson = (value: unknown) => value as Prisma.InputJsonValue;

@Injectable()
export class ImportsService {
  private readonly log = new Logger(ImportsService.name);
  constructor(
    private readonly db: PrismaService,
    private readonly catalog: CatalogWriteService,
    @InjectQueue(IMPORT_QUEUE) private readonly queue: Queue<{ id: string }>,
  ) {}

  /** Lee y valida, sin tocar el catálogo. El dueño revisa el resumen y confirma. */
  async preview(file: Buffer, fileName: string, userId: string) {
    if (!/\.(xlsx|csv)$/i.test(fileName)) throw new BadRequestException('Sube un archivo .xlsx o .csv');
    const read = await inThread<Reading>({ do: 'read', file, name: fileName });
    if (read.unreadable) throw new BadRequestException('No se pudo leer el archivo. ¿Está dañado o protegido?');
    const { rows, errors, skus, paths, payload } = read;
    const [updated, known] = await Promise.all([this.catalog.countKnown(skus), this.catalog.categoryPaths()]);
    const newCategories = paths.filter((path) => !known.has(pathKey(path))).map((path) => path.join(' > '));
    return this.db.$transaction(async (tx) => {
      const job = await tx.importJob.create({
        data: {
          fileName: fileName.slice(0, 200), createdBy: userId, status: errors.length ? 'INVALID' : 'READY', payload: {}, errors: asJson(errors),
          summary: { rows, products: skus.length, created: skus.length - updated, updated, newCategories: newCategories.slice(0, 100) },
        },
        omit: { payload: true },
      });
      // Ya viene en texto: son decenas de MB que este proceso no tiene por qué armar de nuevo
      await tx.$executeRaw`UPDATE import_jobs SET payload = ${payload}::jsonb WHERE id = ${job.id}::uuid`;
      return job;
    }, { timeout: 30_000 });
  }

  async confirm(id: string) {
    // Cambio condicional: un doble clic solo encola una vez
    const { count } = await this.db.importJob.updateMany({ where: { id, status: { in: ['READY', 'FAILED'] } }, data: { status: 'QUEUED', failure: null } });
    if (!count) {
      await this.get(id);
      throw new ConflictException('Esta carga ya se confirmó o tiene errores');
    }
    try {
      await this.enqueue(id);
    } catch (error) {
      this.log.error(error);
      await this.db.importJob.updateMany({ where: { id, status: 'QUEUED' }, data: { status: 'READY' } });
      throw new ServiceUnavailableException('No se pudo programar la carga. Intenta de nuevo.');
    }
    return this.get(id);
  }

  /**
   * Con Redis caído BullMQ espera sin límite; aquí se corta a los 3 s. Si esa tarea entra más tarde
   * no hace daño: apply() solo actúa sobre cargas QUEUED, y una sola vez.
   */
  private async enqueue(id: string) {
    const adding = this.queue.add('apply', { id }, { attempts: 3, backoff: { type: 'exponential', delay: 1000 }, removeOnComplete: true, removeOnFail: 100 });
    adding.catch(() => undefined);
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Redis no respondió')), QUEUE_TIMEOUT_MS); });
    await Promise.race([adding, timeout]).finally(() => clearTimeout(timer));
  }

  /**
   * Retoma lo confirmado que se quedó sin hacer: la API murió antes de encolarlo, o la base falló hasta para anotar que no se pudo.
   * Si tampoco entra ahora, el dueño lo ve y lo reintenta. Si ya estaba en la cola no pasa nada: se aplica una sola vez.
   */
  async resumePending() {
    try {
      const pending = await this.db.importJob.findMany({ where: { status: 'QUEUED' }, select: { id: true } });
      for (const { id } of pending) await this.enqueue(id).catch((e: Error) => this.fail(id, e));
    } catch (error) { this.log.error(error); }
  }

  /** Todo o nada: si algo falla, el catálogo queda como estaba. */
  async apply(id: string) {
    const applied = await this.db.$transaction(async (tx) => {
      const [job] = await tx.$queryRaw<{ status: string; payload: { products: BulkProduct[]; columns: BulkColumns } }[]>`
        SELECT status::text, payload FROM import_jobs WHERE id = ${id}::uuid FOR UPDATE`;
      if (job?.status !== 'QUEUED') return false;
      await this.catalog.applyBulk(tx, job.payload.products, job.payload.columns);
      await tx.importJob.update({ where: { id }, data: { status: 'DONE', finishedAt: new Date(), payload: {} } });
      return true;
    }, { timeout: 120_000, maxWait: 10_000 });
    if (applied) await this.catalog.published();
    return applied;
  }

  async fail(id: string, error: Error) {
    this.log.error(`Carga ${id}: ${error.stack}`);
    await this.db.importJob.updateMany({ where: { id, status: 'QUEUED' }, data: { status: 'FAILED', finishedAt: new Date(), failure: 'No se aplicó ningún cambio. Puedes reintentar.' } });
  }

  list() { return this.db.importJob.findMany({ omit: { payload: true, errors: true }, orderBy: { createdAt: 'desc' }, take: 50 }); }

  async get(id: string) {
    const job = await this.db.importJob.findUnique({ where: { id }, omit: { payload: true } });
    if (!job) throw new NotFoundException('No encontrado');
    return job;
  }

  template() {
    return this.sheet([
      ['NETFLIX-PANTALLA', 'NETFLIX PANTALLA', 'SERVICIOS DIGITALES > STREAMING', 'Descripción del producto', 'DURACIÓN', '30 DIAS', 15000, 'https://ejemplo.com/imagen.jpg', 'activo'],
      ['NETFLIX-PANTALLA', 'NETFLIX PANTALLA', 'SERVICIOS DIGITALES > STREAMING', 'Descripción del producto', 'DURACIÓN', '60 DIAS', 29000, 'https://ejemplo.com/imagen.jpg', 'activo'],
      ['HOTELES', 'HOTELES Y ALOJAMIENTO', 'VIAJES Y TURISMO', 'Sin precio aparece como "Consultar"', null, null, null, null, 'activo'],
      ['INTERNET-900', 'INTERNET 900 MB + PLAN MÓVIL', 'TELECOMUNICACIONES > ETB', 'Se registra por formulario', null, null, 94900, null, 'activo', 'https://docs.google.com/forms/d/e/ejemplo/viewform'],
    ]);
  }

  /** Mismo formato que la plantilla: exportar, editar en Excel y volver a subir. */
  export() { return this.sheet(() => this.catalog.exportRows()); }

  private async sheet(rows: unknown[][] | (() => AsyncIterable<string>)) {
    return Buffer.from(await inThread<Uint8Array>({ do: 'write' }, Array.isArray(rows) ? async function* () { yield JSON.stringify(rows); } : rows));
  }
}
