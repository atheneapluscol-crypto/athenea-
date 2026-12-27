import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import etag from '@fastify/etag';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module.js';
import { REDIS } from './platform/cache.service.js';
import { CONFIG, type ConfigValues } from './platform/config.js';
import { ErrorFilter } from './platform/http.js';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

export async function createApp(trustedProxies: string[]): Promise<NestFastifyApplication> {
  const adapter = new FastifyAdapter({ trustProxy: trustedProxies.length ? trustedProxies : false, bodyLimit: 1024 * 1024, requestTimeout: 30_000 });
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter, { logger: process.env.LOG_LEVEL === 'silent' ? false : ['error', 'warn', 'log'] });
  const config = app.get<ConfigValues>(CONFIG);

  await app.register(helmet);
  await app.register(cookie);
  await app.register(cors, { origin: config.WEB_ORIGINS, credentials: true, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] });
  await app.register(multipart, { limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 0 } });
  await app.register(etag);
  await app.register(rateLimit, {
    max: config.RATE_LIMIT_PER_MINUTE, timeWindow: '1 minute', redis: app.get(REDIS), skipOnError: true,
    allowList: (req) => req.url.startsWith('/health/')
      || (!!config.WEB_SERVER_KEY && req.method === 'GET' && req.headers['x-web-key'] === config.WEB_SERVER_KEY),
    errorResponseBuilder: () => ({ statusCode: 429, message: 'Demasiadas solicitudes. Espera un minuto.' }),
  });
  // Segunda barrera contra CSRF, además de SameSite: otra web no puede escribir con la sesión del usuario
  app.getHttpAdapter().getInstance().addHook('onRequest', async (req, reply) => {
    const { origin } = req.headers;
    if (origin && !SAFE.has(req.method) && !config.WEB_ORIGINS.includes(origin)) {
      return reply.status(403).send({ statusCode: 403, message: 'Origen no permitido' });
    }
  });
  app.useGlobalFilters(new ErrorFilter());
  app.enableShutdownHooks();
  return app;
}
