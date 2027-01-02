import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

const EVERY_MS = 24 * 3_600_000;
/** Una carga que se revisó y nunca se aplicó guarda el Excel completo, y la conversación con el asistente guarda sus hojas. */
const KEEP_DRAFTS_MS = 30 * EVERY_MS, KEEP_SUPPLY_MS = 90 * EVERY_MS;

/** En el proceso de tareas, una vez al día: quita lo vencido para que la base no crezca sin fin. */
@Injectable()
export class CleanupService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger(CleanupService.name);
  private timer?: NodeJS.Timeout;
  constructor(private readonly db: PrismaService) {}
  onApplicationBootstrap() {
    const run = () => void this.run().catch((error) => this.log.error(error));
    run();
    this.timer = setInterval(run, EVERY_MS);
  }
  onModuleDestroy() { clearInterval(this.timer); }

  async run(now = Date.now()) {
    await this.db.session.deleteMany({ where: { expiresAt: { lt: new Date(now) } } });
    await this.db.supportSession.deleteMany({ where: { expiresAt: { lt: new Date(now) } } });
    // De lo que ya se decidió sobre Dropi queda lo que dejamos así, para no volver a preguntarlo, y lo que se ocultó, para reconocerlo si vuelve
    await this.db.supplyChange.deleteMany({ where: { state: 'APPLIED', kind: { notIn: ['gone', 'back'] }, decidedAt: { lt: new Date(now - KEEP_SUPPLY_MS) } } });
    await this.db.supplyReport.deleteMany({ where: { receivedAt: { lt: new Date(now - KEEP_SUPPLY_MS) } } });
    await this.db.assistantMessage.deleteMany({ where: { createdAt: { lt: new Date(now - KEEP_DRAFTS_MS) } } });
    await this.db.importJob.deleteMany({ where: { status: 'READY', createdAt: { lt: new Date(now - KEEP_DRAFTS_MS) } } });
  }
}
