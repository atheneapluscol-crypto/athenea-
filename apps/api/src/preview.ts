import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { getQueueToken } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { waitUntil } from '@vercel/functions';
import { AppModule } from './app.module.js';
import { createAdapter, setUp } from './app.js';
import { ImagesModule, ImagesService, STORAGE } from './modules/images/index.js';
import { FOREVER, type ImageStorage } from './modules/images/storage.js';
import { ImportsService } from './modules/imports/index.js';
import { IMPORT_QUEUE } from './modules/imports/imports.service.js';
import { EXTENSIONS, MediaService } from './modules/media/index.js';
import { CacheService, NOTIFY_WEB, REDIS, type CacheSpace, type NotifyWeb } from './platform/cache.service.js';
import { CONFIG, loadConfig, type ConfigValues } from './platform/config.js';

/**
 * La API para la vista previa en Vercel, y solo para eso: la de verdad es main.ts y worker.ts, con deploy/.
 * Allí no hay Redis ni un proceso de tareas encendido, así que aquí se cambian esas piezas y nada más:
 * las lecturas van a la base (la web ya guarda sus páginas), y las tareas corren al terminar cada respuesta.
 */
const log = new Logger('Preview');
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const need = (name: string) => { const value = process.env[name]; if (!value) throw new Error(`Falta ${name}`); return value; };

/** Lo que se usa de Redis fuera de la caché: contar contraseñas fallidas. Cada copia lleva su cuenta. */
class Counters {
  private readonly counts = new Map<string, { value: number; until: number }>();
  async get(key: string) { const kept = this.counts.get(key); return kept && kept.until > Date.now() ? String(kept.value) : null; }
  async del(key: string) { return Number(this.counts.delete(key)); }
  async ping() { return 'PONG'; }
  disconnect() { this.counts.clear(); }
  multi() {
    const steps: (() => void)[] = [];
    const chain = {
      incr: (key: string) => { steps.push(() => { const kept = this.counts.get(key); this.counts.set(key, kept && kept.until > Date.now() ? { ...kept, value: kept.value + 1 } : { value: 1, until: Infinity }); }); return chain; },
      expire: (key: string, seconds: number) => { steps.push(() => { this.counts.get(key)!.until = Date.now() + seconds * 1000; }); return chain; },
      exec: async () => { for (const step of steps) step(); },
    };
    return chain;
  }
}

/** Sin versiones compartidas, guardar algo aquí dejaría a otra copia mostrando lo anterior. */
@Injectable()
class NoCache {
  constructor(@Inject(NOTIFY_WEB) private readonly notifyWeb?: NotifyWeb) {}
  async json(_space: CacheSpace, _key: string, load: () => Promise<unknown>) { return JSON.stringify(await load()); }
  async invalidate(space: CacheSpace, tags: string[] = [space]) { if (tags.length) this.notifyWeb?.(tags); }
}

/** El almacén de archivos de Supabase, en la carpeta pública `media`. */
const bucket = async (path: string, init: RequestInit) => {
  const key = need('SUPABASE_SERVICE_ROLE_KEY');
  const res = await fetch(`${need('SUPABASE_URL')}/storage/v1/object/${path}`, { ...init, headers: { apikey: key, authorization: `Bearer ${key}`, ...init.headers }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`El almacenamiento respondió ${res.status}`);
  return res;
};

const storage: ImageStorage = {
  get publicUrl() { return need('MEDIA_PUBLIC_URL'); },
  async put({ key, body, contentType }) {
    await bucket(`media/${key}`, { method: 'POST', body: new Uint8Array(body), headers: { 'content-type': contentType, 'cache-control': FOREVER, 'x-upsert': 'true' } });
  },
};

@Injectable()
class PreviewMedia extends MediaService {
  constructor(@Inject(CONFIG) config: ConfigValues) { super(config); }
  override async createUpload({ contentType }: Parameters<MediaService['createUpload']>[0]) {
    const key = `subidas/${randomUUID()}.${EXTENSIONS[contentType]}`;
    const { url } = await (await bucket(`upload/sign/media/${key}`, { method: 'POST' })).json() as { url: string };
    return { uploadUrl: `${need('SUPABASE_URL')}/storage/v1${url}`, publicUrl: `${storage.publicUrl}/${key}`, method: 'PUT', headers: { 'content-type': contentType } };
  }
}

/** Cargas confirmadas en esta copia. Corren al terminar la respuesta, antes de preparar las fotos que traigan. */
const jobs: (() => Promise<unknown>)[] = [];

async function start(): Promise<NestFastifyApplication> {
  const queue = {
    on: () => undefined, close: async () => undefined,
    add: async (_name: string, { id }: { id: string }) => {
      const imports = app.get(ImportsService, { strict: false });
      jobs.push(() => imports.apply(id).catch((error: Error) => imports.fail(id, error)));
    },
  };
  const module = await Test.createTestingModule({ imports: [AppModule, ImagesModule] })
    .overrideProvider(REDIS).useValue(new Counters())
    .overrideProvider(CacheService).useClass(NoCache)
    .overrideProvider(getQueueToken(IMPORT_QUEUE)).useValue(queue)
    .overrideProvider(MediaService).useClass(PreviewMedia)
    .overrideProvider(STORAGE).useValue(storage)
    .setLogger(new Logger())
    .compile();
  const app = module.createNestApplication<NestFastifyApplication>(createAdapter(loadConfig(process.env).TRUSTED_PROXIES));
  await setUp(app);
  // El CDN de Vercel guardaría estas respuestas y, al rehacer una página, la web recibiría lo de antes
  app.getHttpAdapter().getInstance().addHook('onSend', async (_req, reply) => { reply.header('vercel-cdn-cache-control', 'no-store'); });
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

/** Lo que haría el proceso de tareas. Las esperas dejan salir los avisos a la web, que no se hacen esperar. */
async function afterwards(running: Promise<NestFastifyApplication>, answered: Promise<unknown>) {
  await answered;
  const app = await running;
  for (let job = jobs.shift(); job; job = jobs.shift()) await job();
  await wait(1_000);
  await app.get(ImagesService, { strict: false }).sync();
  await wait(1_000);
}

let app: Promise<NestFastifyApplication> | undefined;
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  app ??= start();
  // 'close' puede demorarse varios segundos con la conexión abierta; también sirve si el visitante se va antes
  const answered = Promise.race([once(res, 'finish'), once(res, 'close')]);
  // Se pide al llegar: Vercel congela la función apenas responde, y después ya no escucha
  if (req.method !== 'GET' && req.url?.startsWith('/admin/')) waitUntil(afterwards(app, answered).catch((error: Error) => log.error(error)));
  // Un arranque fallido no se queda guardado: la siguiente visita lo intenta de nuevo
  const ready = await app.catch((error: Error) => { app = undefined; log.error(error); return undefined; });
  if (ready) ready.getHttpAdapter().getInstance().server.emit('request', req, res);
  else res.writeHead(503, { 'content-type': 'application/json', 'retry-after': '2' }).end('{"statusCode":503,"message":"Intenta de nuevo en unos segundos."}');
  await answered;
}
