import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

const EVERY_MS = 24 * 3_600_000;
/** Una carga que se revisó y nunca se aplicó guarda el Excel completo. */
const KEEP_DRAFTS_MS = 30 * EVERY_MS;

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
    const expired = { where: { expiresAt: { lt: new Date(now) } } };
    await this.db.session.deleteMany(expired);
    await this.db.passwordReset.deleteMany(expired);
    await this.db.importJob.deleteMany({ where: { status: 'READY', createdAt: { lt: new Date(now - KEEP_DRAFTS_MS) } } });
  }
}
