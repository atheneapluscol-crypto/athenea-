import { resolve } from 'node:path';
import cookie from '@fastify/cookie';
import etag from '@fastify/etag';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import type { Redis } from 'ioredis';
import { AppModule } from './app.module.js';
import { SESSION_COOKIE } from './modules/identity/index.js';
import { SUPPORT_COOKIE } from './modules/support/index.js';
import { REDIS } from './platform/cache.service.js';
import { CONFIG, type ConfigValues } from './platform/config.js';
import { ErrorFilter } from './platform/http.js';
import { countIn } from './platform/limits.js';
import { sha256 } from './platform/text.js';

const MEDIA = '/media/';
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
const PANEL_ROUTE = /^\/(admin|auth)(\/|$)/;
const SUPPORT_SESSION_ROUTE = /^\/support\/(me|sync|messages|messages\/upload|orders\/claim|logout)(\?|$)/;

export const createAdapter = (trustedProxies: string[]) => new FastifyAdapter({ trustProxy: trustedProxies.length ? trustedProxies : false, bodyLimit: 1024 * 1024, requestTimeout: 30_000 });

export async function createApp(trustedProxies: string[]): Promise<NestFastifyApplication> {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, createAdapter(trustedProxies), { logger: process.env.LOG_LEVEL === 'silent' ? false : ['error', 'warn', 'log'] });
  return setUp(app, app.get<Redis>(REDIS));
}

/** Seguridad, límites y errores. Sin Redis, cada copia lleva su propia cuenta de solicitudes por IP. */
export async function setUp(app: NestFastifyApplication, redis?: Redis): Promise<NestFastifyApplication> {
  const config = app.get<ConfigValues>(CONFIG);

  await app.register(helmet);
  await app.register(cookie);
  await app.register(multipart, { limits: { fileSize: 20 * 1024 * 1024, files: 1, fields: 0 } });
  await app.register(etag);
  await app.register(rateLimit, {
    max: config.RATE_LIMIT_PER_MINUTE, timeWindow: '1 minute', ...(redis ? { store: countIn(redis) } : {}),
    // En el panel y el chat con sesión se cuenta por persona (respaldado por el límite por IP en nginx): varios usuarios pueden compartir NAT/Wi-Fi.
    keyGenerator: (req) => {
      if (req.url.startsWith('/admin/') && req.cookies?.[SESSION_COOKIE]) return `${req.ip}:${sha256(req.cookies[SESSION_COOKIE]!)}`;
      if (SUPPORT_SESSION_ROUTE.test(req.url) && req.cookies?.[SUPPORT_COOKIE]) return `${req.ip}:s:${sha256(req.cookies[SUPPORT_COOKIE]!)}`;
      return req.ip;
    },
    allowList: (req) => req.url === '/health/live' || req.url.startsWith(MEDIA)
      || (!!config.WEB_SERVER_KEY && req.method === 'GET' && req.headers['x-web-key'] === config.WEB_SERVER_KEY),
    errorResponseBuilder: () => ({ statusCode: 429, message: 'Demasiadas solicitudes. Espera un minuto.' }),
  });
  if (config.MEDIA_DIR) await app.register(fastifyStatic, { root: resolve(config.MEDIA_DIR), prefix: MEDIA, decorateReply: false, index: false, dotfiles: 'ignore', maxAge: '365d', immutable: true });
  let inFlight = 0;
  app.getHttpAdapter().getInstance().addHook('onRequest', async (req, reply) => {
    if (inFlight >= config.MAX_IN_FLIGHT && !req.url.startsWith('/health/')) return reply.status(503).header('retry-after', '2').send({ statusCode: 503, message: 'Hay mucha gente en este momento. Intenta de nuevo en unos segundos.' });
    inFlight++;
    // También termina si el visitante se va antes de la respuesta
    reply.raw.once('close', () => { inFlight--; });
  });
  app.getHttpAdapter().getInstance().addHook('onRequest', async (req, reply) => {
    const { origin, host } = req.headers, panel = PANEL_ROUTE.test(req.routeOptions.url ?? '') ? config.PANEL_URL : undefined;
    // Desde el dominio de la página, las rutas del panel responden igual que una que no existe. nginx ya las tapa; esto cubre lo que se le escape
    if (panel && host !== panel.host) return reply.callNotFound();
    // Segunda barrera contra CSRF, además de SameSite: otra web no puede escribir con la sesión del usuario. La página pública tampoco
    if (origin && !SAFE.has(req.method) && !(panel ? [panel.origin] : config.WEB_ORIGINS).includes(origin)) {
      return reply.status(403).send({ statusCode: 403, message: 'Origen no permitido' });
    }
  });
  app.useGlobalFilters(new ErrorFilter());
  app.enableShutdownHooks();
  return app;
}
