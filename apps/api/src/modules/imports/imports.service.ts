import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import writeExcel from 'write-excel-file/node';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../platform/prisma.service.js';
import { CatalogWriteService, pathKey, type BulkColumns, type BulkProduct } from '../catalog/index.js';
import { DEFAULT_VARIANT, HEADERS, STATUS_LABELS, parseTable, readTable } from './parse.js';

export const IMPORT_QUEUE = 'catalog-import';
const QUEUE_TIMEOUT_MS = 3000;
const asJson = (value: unknown) => value as Prisma.InputJsonValue;
const STATUS_NAMES = Object.fromEntries(Object.entries(STATUS_LABELS).map(([es, en]) => [en, es]));
/** Un texto que empieza por = + - @ podría ejecutarse como fórmula en Excel; como celda de texto es inerte. */
const sheet = (rows: (string | number | null)[][]) =>
  writeExcel([HEADERS.map((value) => ({ value, fontWeight: 'bold' as const })), ...rows.map((r) => r.map((value) => (value === null ? null : typeof value === 'number' ? { value, type: Number } : { value, type: String })))]).toBuffer();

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
    const table = await readTable(file, fileName).catch(() => { throw new BadRequestException('No se pudo leer el archivo. ¿Está dañado o protegido?'); });
    const { products, columns, errors, rows } = parseTable(table);
    const [known, paths] = await Promise.all([this.catalog.knownSkus(products.map((p) => p.sku)), this.catalog.categoryPaths()]);
    const newCategories = new Set(products.filter((p) => p.categoryPath.length && !paths.has(pathKey(p.categoryPath))).map((p) => p.categoryPath.join(' > ')));
    const updated = products.filter((p) => known.has(p.sku)).length;
    const job = await this.db.importJob.create({
      data: {
        fileName: fileName.slice(0, 200), createdBy: userId, status: errors.length ? 'INVALID' : 'READY',
        payload: asJson(errors.length ? {} : { products, columns }), errors: asJson(errors),
        summary: { rows, products: products.length, created: products.length - updated, updated, newCategories: [...newCategories].slice(0, 100) },
      },
      omit: { payload: true },
    });
    return job;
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

  /** Al arrancar: retoma lo confirmado que nunca llegó a la cola, por ejemplo si la API murió justo ahí. */
  async resumePending() {
    const pending = await this.db.importJob.findMany({ where: { status: 'QUEUED' }, select: { id: true } });
    for (const { id } of pending) await this.enqueue(id).catch((e) => this.log.error(e));
    return pending.length;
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
    return sheet([
      ['NETFLIX-PANTALLA', 'NETFLIX PANTALLA', 'SERVICIOS DIGITALES > STREAMING', 'Descripción del producto', 'DURACIÓN', '30 DIAS', 15000, 'https://ejemplo.com/imagen.jpg', 'activo'],
      ['NETFLIX-PANTALLA', 'NETFLIX PANTALLA', 'SERVICIOS DIGITALES > STREAMING', 'Descripción del producto', 'DURACIÓN', '60 DIAS', 29000, 'https://ejemplo.com/imagen.jpg', 'activo'],
      ['HOTELES', 'HOTELES Y ALOJAMIENTO', 'VIAJES Y TURISMO', 'Sin precio aparece como "Consultar"', null, null, null, null, 'activo'],
    ]);
  }

  /** Mismo formato que la plantilla: exportar, editar en Excel y volver a subir. */
  async export() {
    const [paths, products] = await this.catalog.exportRows();
    return sheet(products.flatMap((p) => p.variants.map((v) => [
      p.sku, p.name, paths.get(p.categoryId) ?? '', p.description, p.optionName, v.label === DEFAULT_VARIANT ? null : v.label, v.price, p.imageUrls.join(' '), STATUS_NAMES[p.status] ?? 'activo',
    ])));
  }
}
