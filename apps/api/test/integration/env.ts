import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import 'reflect-metadata';

export const TEST_DB = process.env.TEST_DATABASE_URL ?? 'postgresql://athenea:athenea@127.0.0.1:55432/athenea_test';
/** Cada proceso de pruebas tiene su base y su Redis: los archivos corren a la vez sin estorbarse. */
export const WORKERS = process.env.CI ? 2 : 4;
const worker = Number(process.env.VITEST_POOL_ID ?? 1);
const redis = `${process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:56379'}/${10 + worker}`;
Object.assign(process.env, {
  NODE_ENV: 'test', LOG_LEVEL: 'silent', DATABASE_URL: `${TEST_DB}_${worker}`, REDIS_URL: redis, WEB_ORIGINS: 'https://web.test',
  RATE_LIMIT_PER_MINUTE: '100000', WEB_SERVER_KEY: 'clave-del-servidor-web-123', BUNNY_LIBRARY_ID: '123', BUNNY_TOKEN_KEY: 'clave',
  MEDIA_DIR: mkdtempSync(join(tmpdir(), 'athenea-')), MAX_IN_FLIGHT: '80',
  R2_ENDPOINT: 'https://r2.test', R2_BUCKET: 'b', R2_ACCESS_KEY_ID: 'id', R2_SECRET_ACCESS_KEY: 'secreto', R2_PUBLIC_URL: 'https://cdn.test',
});
