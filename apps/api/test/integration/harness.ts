import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { Redis } from 'ioredis';
import { createApp } from '../../src/app.js';
import { hashPassword } from '../../src/modules/identity/index.js';
import { CacheService, REDIS } from '../../src/platform/cache.service.js';
import { PrismaService } from '../../src/platform/prisma.service.js';

export const PASSWORD = 'clave-de-prueba-1';
export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export async function startApp() {
  const app: NestFastifyApplication = await createApp([]);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  const db = app.get(PrismaService);
  const redis = app.get<Redis>(REDIS);
  const passwordHash = await hashPassword(PASSWORD);

  const call = async (method: Method, url: string, options: { body?: unknown; cookie?: string; headers?: Record<string, string> } = {}) => {
    const res = await app.inject({
      method, url, payload: options.body as object | undefined,
      headers: { ...(options.cookie ? { cookie: options.cookie } : {}), ...options.headers },
    });
    const isJson = String(res.headers['content-type']).includes('json');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { status: res.statusCode, headers: res.headers, raw: res.rawPayload, body: (isJson && res.payload ? JSON.parse(res.payload) : res.payload) as any };
  };
  const cookieOf = (headers: Record<string, unknown>) => String([headers['set-cookie']].flat()[0]).split(';')[0]!;

  return {
    app, db, redis, call, cookieOf,
    async reset() {
      await db.$executeRaw`TRUNCATE users, categories, import_jobs, courses, orders, site_settings, audit_logs, images, live_sessions, tasks, referrals CASCADE`;
      await redis.flushdb();
      // La memoria del proceso también: cada prueba empieza como una API recién encendida
      const cache = app.get(CacheService) as unknown as { memory: Map<string, unknown>; versions: Map<string, unknown> };
      cache.memory.clear(); cache.versions.clear();
    },
    async admin(email = 'admin@test.co') {
      const user = await db.user.create({ data: { email, name: 'Admin', passwordHash } });
      const res = await call('POST', '/auth/login', { body: { email, password: PASSWORD } });
      return { id: user.id, email, cookie: cookieOf(res.headers) };
    },
    upload(url: string, cookie: string, filename: string, content: Buffer | string) {
      const boundary = 'X-LIMITE';
      const payload = Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`),
        Buffer.from(content), Buffer.from(`\r\n--${boundary}--\r\n`),
      ]);
      return call('POST', url, { cookie, body: payload, headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } });
    },
  };
}
export type Harness = Awaited<ReturnType<typeof startApp>>;
