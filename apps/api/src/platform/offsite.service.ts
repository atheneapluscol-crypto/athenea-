import { openAsBlob } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { AwsClient } from 'aws4fetch';
import { CONFIG, type ConfigValues } from './config.js';

const EVERY_MS = 3_600_000;

/** En el proceso de tareas: lleva a R2 la última copia de la base. Si se pierde el servidor, no se pierde el negocio. */
@Injectable()
export class OffsiteService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger(OffsiteService.name);
  private timer?: NodeJS.Timeout;
  constructor(@Inject(CONFIG) private readonly config: ConfigValues) {}
  onApplicationBootstrap() {
    const run = () => void this.run().then((sent) => { if (sent) this.log.log(`Copia fuera del servidor: ${sent}`); }, (error) => this.log.error(`La copia no salió del servidor: ${error}`));
    run();
    this.timer = setInterval(run, EVERY_MS);
  }
  onModuleDestroy() { clearInterval(this.timer); }

  /** El nombre de la que se envió; nada si ya estaba allá o si no está configurado. */
  async run(): Promise<string | undefined> {
    const { BACKUP_DIR: dir, R2_ENDPOINT: endpoint, R2_BACKUP_BUCKET: bucket, R2_BACKUP_KEY_ID: accessKeyId, R2_BACKUP_SECRET: secretAccessKey } = this.config;
    if (!dir || !endpoint || !bucket || !accessKeyId || !secretAccessKey) return undefined;
    const last = (await readdir(dir)).filter((name) => /^athenea-.*\.dump$/.test(name)).toSorted().at(-1);
    if (!last) return undefined;
    const client = new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto' }), url = `${endpoint.replace(/\/$/, '')}/${bucket}/${last}`;
    const body = await openAsBlob(join(dir, last)), kept = await client.fetch(url, { method: 'HEAD' });
    if (kept.ok && Number(kept.headers.get('content-length')) === body.size) return undefined;
    const res = await client.fetch(url, { method: 'PUT', body, headers: { 'content-type': 'application/octet-stream' }, signal: AbortSignal.timeout(30 * 60_000) });
    if (!res.ok) throw new Error(`el almacenamiento respondió ${res.status}`);
    return last;
  }
}
