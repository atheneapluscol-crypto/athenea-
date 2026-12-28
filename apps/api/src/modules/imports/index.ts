import { InjectQueue, OnWorkerEvent, Processor, WorkerHost, BullModule } from '@nestjs/bullmq';
import { BadRequestException, Controller, Get, Header, HttpCode, Module, Param, PayloadTooLargeException, Post, Req as Request, StreamableFile, type OnApplicationBootstrap, type OnModuleInit } from '@nestjs/common';
import { storable, type SessionUser } from '@athenea/contracts';
import type { Job, Queue } from 'bullmq';
import { Access, CurrentUser, uuid, type Req } from '../../platform/http.js';
import { CatalogModule } from '../catalog/index.js';
import { IMPORT_QUEUE, ImportsService } from './imports.service.js';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

@Controller('admin/imports') @Access('admin')
class ImportsController {
  constructor(private readonly imports: ImportsService) {}
  @Get('template') @Header('content-disposition', 'attachment; filename="plantilla-productos.xlsx"')
  async template() { return new StreamableFile(await this.imports.template(), { type: XLSX }); }
  @Get('export') @Header('content-disposition', 'attachment; filename="productos.xlsx"')
  async export() { return new StreamableFile(await this.imports.export(), { type: XLSX }); }
  @Get() list() { return this.imports.list(); }
  @Get(':id') get(@Param('id', uuid) id: string) { return this.imports.get(id); }
  @Post()
  async upload(@Request() req: Req, @CurrentUser() user: SessionUser) {
    const file = req.isMultipart() ? await req.file().catch(() => undefined) : undefined;
    if (!file) throw new BadRequestException('Adjunta un archivo .xlsx o .csv');
    const content = await file.toBuffer();
    // Si el tope cae en el último trozo, el archivo llega recortado y sin error: faltarían productos sin que nadie lo note
    if (file.file.truncated) throw new PayloadTooLargeException('El archivo pesa demasiado. Divídelo en varios.');
    return this.imports.preview(content, storable(file.filename), user.id);
  }
  @Post(':id/confirm') @HttpCode(202) confirm(@Param('id', uuid) id: string) { return this.imports.confirm(id); }
}

@Processor(IMPORT_QUEUE, { concurrency: 1 })
export class ImportsProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(private readonly imports: ImportsService) { super(); }
  async onApplicationBootstrap() {
    // Sin este manejador, una caída de Redis tumbaría el proceso
    this.worker.on('error', () => undefined);
    await this.imports.resumePending();
  }
  override process(job: Job<{ id: string }>) { return this.imports.apply(job.data.id); }
  @OnWorkerEvent('failed')
  async failed(job: Job<{ id: string }> | undefined, error: Error) {
    if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) await this.imports.fail(job.data.id, error);
  }
}

@Module({
  imports: [CatalogModule, BullModule.registerQueue({ name: IMPORT_QUEUE })],
  controllers: [ImportsController], providers: [ImportsService], exports: [ImportsService],
})
export class ImportsModule implements OnModuleInit {
  constructor(@InjectQueue(IMPORT_QUEUE) private readonly queue: Queue) {}
  // Sin este manejador, una caída de Redis tumbaría el proceso
  onModuleInit() { this.queue.on('error', () => undefined); }
}
export { ImportsService };
