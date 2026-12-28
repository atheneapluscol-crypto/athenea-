import { Inject, Injectable, Logger, Module, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS, VERSION_KEYS } from '../../platform/cache.service.js';
import { CatalogModule } from '../catalog/index.js';
import { SiteModule } from '../site/index.js';
import { TrainingModule } from '../training/index.js';
import { DOWNLOAD, downloadProvider, ImagesService, STORAGE, storageProvider } from './images.service.js';

const LOOK_EVERY_MS = 2_000;
const ANYWAY_EVERY_MS = 10 * 60_000;

/**
 * En el proceso de tareas. Mira cada 2 s si alguien guardó algo (cambia la versión de la caché) y entonces revisa las
 * imágenes. No depende de una cola: si un aviso se pierde, la siguiente revisión lo encuentra.
 */
@Injectable()
export class ImagesWatcher implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger(ImagesWatcher.name);
  private timer?: NodeJS.Timeout;
  private seen?: string;
  private last = 0;
  private stopped = false;
  constructor(private readonly images: ImagesService, @Inject(REDIS) private readonly redis: Redis) {}
  onApplicationBootstrap() { this.next(0); }
  onModuleDestroy() { this.stopped = true; clearTimeout(this.timer); }

  private next(wait: number) { if (!this.stopped) this.timer = setTimeout(() => void this.look().finally(() => this.next(LOOK_EVERY_MS)), wait); }
  private async look() {
    const now = await this.redis.mget(VERSION_KEYS).then((v) => v.join(), () => this.seen);
    if (now === this.seen && Date.now() - this.last < ANYWAY_EVERY_MS) return;
    // Se anota antes de revisar: lo que se guarde mientras tanto provoca otra vuelta
    this.seen = now; this.last = Date.now();
    const { more } = await this.images.sync().catch((error) => { this.log.error(error); return { more: true }; });
    if (more) this.seen = undefined;
  }
}

@Module({ imports: [CatalogModule, TrainingModule, SiteModule], providers: [ImagesService, storageProvider, downloadProvider], exports: [ImagesService] })
export class ImagesModule {}
export { DOWNLOAD, ImagesService, STORAGE };
