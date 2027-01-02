import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { Redis } from 'ioredis';
import { vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { hashCode } from '../../src/modules/identity/index.js';
import { CacheService, REDIS } from '../../src/platform/cache.service.js';
import { PrismaService } from '../../src/platform/prisma.service.js';

export const CODE = 'PRBA-2345-WXYZ';
export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export async function startApp(trustedProxies: string[] = []) {
  const app: NestFastifyApplication = await createApp(trustedProxies);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  const db = app.get(PrismaService);
  const redis = app.get<Redis>(REDIS);
  const passwordHash = await hashCode(CODE.replaceAll('-', ''));

  const call = async (method: Method, url: string, options: { body?: unknown; cookie?: string; headers?: Record<string, string>; ip?: string } = {}) => {
    const res = await app.inject({
      method, url, payload: options.body as object | undefined, ...(options.ip ? { remoteAddress: options.ip } : {}),
      headers: { ...(options.cookie ? { cookie: options.cookie } : {}), ...options.headers },
    });
    const isJson = /^application\/(problem\+)?json/.test(String(res.headers['content-type']));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { status: res.statusCode, headers: res.headers, raw: res.rawPayload, body: (isJson && res.payload ? JSON.parse(res.payload) : res.payload) as any };
  };
  const cookieOf = (headers: Record<string, unknown>) => String([headers['set-cookie']].flat()[0]).split(';')[0]!;

  return {
    app, db, redis, call, cookieOf,
    async reset() {
      // Con tablas casi vacías, borrar cuesta 1 ms y TRUNCATE 37
      // Limpiar no es lo que se prueba: si el equipo está ahogado y la conexión no llega a tiempo, se intenta otra vez
      await vi.waitFor(() => db.$transaction(['UPDATE categories SET parent_id = NULL', ...['licenses', 'support_sessions', 'support_messages', 'support_threads', 'orders', 'order_days', 'products', 'categories', 'users', 'import_jobs', 'courses', 'audit_logs', 'images', 'live_sessions', 'tasks', 'applicants', 'referrals', 'supply_changes', 'supply_reports'].map((t) => `DELETE FROM ${t}`)].map((sql) => db.$executeRawUnsafe(sql))), { timeout: 20_000, interval: 200 });
      await redis.flushdb();
      // La memoria del proceso también: cada prueba empieza como una API recién encendida
      const cache = app.get(CacheService) as unknown as { memory: Map<string, unknown>; versions: Map<string, unknown> };
      cache.memory.clear(); cache.versions.clear();
    },
    /** Las rutas de verdad registradas, con sus parámetros: una nueva entra sola en las pruebas que las recorren. */
    routes() {
      const found: { method: Method; path: string }[] = [], stack: string[] = [];
      for (const line of app.getHttpAdapter().getInstance().printRoutes({ commonPrefix: false }).split('\n')) {
        const m = /^([│\s]*)[├└]── (\S*)(?: \(([A-Z, ]+)\))?/.exec(line);
        // `*` son los archivos de /media/, que el listado muestra sin su carpeta: no es una ruta de la API
        if (!m || m[2] === '*') continue;
        stack.length = m[1]!.length / 4; stack.push(m[2]!);
        for (const method of m[3]?.split(', ') ?? []) if (method !== 'HEAD' && method !== 'OPTIONS') found.push({ method: method as Method, path: stack.join('').replace(/:\w+\|/g, '') });
      }
      return found;
    },
    /** Una categoría con un producto de dos plazos, y el dueño con su sesión abierta. */
    async catalog() {
      const category = await db.category.create({ data: { slug: 'streaming', name: 'STREAMING' } });
      const admin = await this.admin();
      const create = (over: object = {}) => call('POST', '/admin/catalog/products', {
        cookie: admin.cookie, body: { name: 'NETFLIX PANTALLA', categoryId: category.id, variants: [{ label: '30 DIAS', price: 8000 }, { label: '60 DIAS', price: 15000 }], ...over },
      });
      return { category, admin, create, product: (await create()).body };
    },
    async admin() {
      const user = await db.user.findFirst({ where: { role: 'OWNER' } }) ?? await db.user.create({ data: { role: 'OWNER', name: 'Admin', passwordHash } });
      const res = await call('POST', '/auth/login', { body: { code: CODE } });
      return { id: user.id, cookie: cookieOf(res.headers) };
    },
    upload(url: string, cookie: string, filename: string, content: Buffer | string, type = 'application/octet-stream', headers: Record<string, string> = {}, fields: Record<string, string> = {}) {
      const boundary = 'X-LIMITE';
      const payload = Buffer.concat([
        ...Object.entries(fields).map(([name, value]) => Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`)),
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${type}\r\n\r\n`),
        Buffer.from(content), Buffer.from(`\r\n--${boundary}--\r\n`),
      ]);
      return call('POST', url, { cookie, body: payload, headers: { ...headers, 'content-type': `multipart/form-data; boundary=${boundary}` } });
    },
  };
}
export type Harness = Awaited<ReturnType<typeof startApp>>;
