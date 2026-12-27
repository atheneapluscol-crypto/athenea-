import { Inject, Injectable, Logger } from '@nestjs/common';
import { ownImage } from '@athenea/contracts';
import { CONFIG, type ConfigValues } from '../../platform/config.js';
import { PrismaService } from '../../platform/prisma.service.js';
import { CatalogWriteService } from '../catalog/index.js';
import { SiteService } from '../site/index.js';
import { TrainingService } from '../training/index.js';
import { download } from './download.js';
import { createStorage, type ImageStorage } from './storage.js';
import { prepareImage } from './variants.js';

export const STORAGE = Symbol('STORAGE');
export const DOWNLOAD = Symbol('DOWNLOAD');
export const storageProvider = { provide: STORAGE, inject: [CONFIG], useFactory: (config: ConfigValues) => createStorage(config) };
export const downloadProvider = { provide: DOWNLOAD, useValue: (url: string) => download(url) };

const AT_ONCE = 2;
/** Cada cuántas imágenes nuevas se publican. Una carga de miles va apareciendo; no espera a la última. */
const BATCH = 20;
/** Espera antes de cada reintento, en minutos. Después de la última, una vez al día. */
const RETRY_MINUTES = [1, 10, 60, 1440];

/**
 * Trae a nuestro almacenamiento cada imagen enlazada en el sitio, la deja lista en varios tamaños y cambia el
 * enlace. Visitar la página nunca descarga ni convierte nada: solo entrega archivos ya hechos.
 */
@Injectable()
export class ImagesService {
  private readonly log = new Logger(ImagesService.name);
  constructor(
    private readonly db: PrismaService,
    private readonly catalog: CatalogWriteService, private readonly training: TrainingService, private readonly site: SiteService,
    @Inject(STORAGE) private readonly storage: ImageStorage | null,
    @Inject(DOWNLOAD) private readonly fetchImage: (url: string) => Promise<Buffer>,
  ) {}

  /** Deja al día todo lo pendiente. Dos procesos a la vez no repiten trabajo: el segundo se retira. */
  async sync(): Promise<{ ready: number; failed: number }> {
    if (!this.storage) return { ready: 0, failed: 0 };
    const [lock] = await this.db.$queryRaw<{ ok: boolean }[]>`
      INSERT INTO images (source, next_try_at, updated_at) VALUES ('lock', now() + interval '2 minutes', now())
      ON CONFLICT (source) DO UPDATE SET next_try_at = EXCLUDED.next_try_at WHERE images.next_try_at < now() RETURNING true AS ok`;
    if (!lock) return { ready: 0, failed: 0 };
    try { return await this.run(); } finally { await this.db.image.update({ where: { source: 'lock' }, data: { nextTryAt: new Date(0) } }); }
  }

  private async run() {
    const linked = (await Promise.all([this.catalog.imageUrls(), this.training.imageUrls(), this.site.imageUrls()])).flat();
    const pending = [...new Set(linked)].filter((url) => !this.isOurs(url));
    const known = new Map((await this.db.image.findMany({ where: { source: { in: pending } } })).map((i) => [i.source, i]));
    const now = new Date(), done = new Map(pending.flatMap((url) => { const own = known.get(url)?.url; return own ? [[url, own] as const] : []; }));
    // Las que ya se habían traído (un Excel que se vuelve a subir, por ejemplo) se enlazan sin descargarlas otra vez
    await this.publish(done);
    const wanted = pending.filter((url) => !done.has(url) && !((known.get(url)?.nextTryAt ?? now) > now));
    let ready = done.size, failed = 0;
    for (let i = 0; i < wanted.length; i += BATCH) {
      const batch = wanted.slice(i, i + BATCH), found = new Map<string, string>();
      await Promise.all(Array.from({ length: AT_ONCE }, async () => {
        for (let url = batch.shift(); url; url = batch.shift()) { const own = await this.adopt(url, known.get(url)?.attempts ?? 0); if (own) found.set(url, own); else failed++; }
      }));
      await this.publish(found);
      ready += found.size;
      await this.db.image.update({ where: { source: 'lock' }, data: { nextTryAt: new Date(Date.now() + 120_000) } });
    }
    if (ready || failed) this.log.log(`Imágenes listas: ${ready}. Sin poder traer: ${failed}`);
    return { ready, failed };
  }

  private isOurs(url: string) { return url.startsWith(`${this.storage!.publicUrl}/`) && ownImage(url) !== null; }

  private async adopt(source: string, attempts: number): Promise<string | null> {
    try {
      const { files } = await prepareImage(await this.fetchImage(source));
      for (const file of files) await this.storage!.put(file);
      const url = `${this.storage!.publicUrl}/${files.at(-1)!.key}`;
      await this.db.image.upsert({ where: { source }, create: { source, url }, update: { url, error: null, nextTryAt: null } });
      return url;
    } catch (error) {
      const wait = RETRY_MINUTES[Math.min(attempts, RETRY_MINUTES.length - 1)]!;
      const data = { attempts: attempts + 1, error: String((error as Error).message).slice(0, 300), nextTryAt: new Date(Date.now() + wait * 60_000) };
      await this.db.image.upsert({ where: { source }, create: { source, ...data }, update: data });
      this.log.warn(`No se pudo traer una imagen: ${data.error}`);
      return null;
    }
  }

  private async publish(urls: Map<string, string>) {
    if (!urls.size) return;
    await this.catalog.replaceImages(urls);
    await this.training.replaceImages(urls);
    await this.site.replaceImages(urls);
  }
}
