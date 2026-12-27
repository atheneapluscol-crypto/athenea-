import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import 'reflect-metadata';

export const TEST_DB = process.env.TEST_DATABASE_URL ?? 'postgresql://athenea:athenea@127.0.0.1:55432/athenea_test';
export const TEST_REDIS = process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:56379/1';
Object.assign(process.env, {
  NODE_ENV: 'test', LOG_LEVEL: 'silent', DATABASE_URL: TEST_DB, REDIS_URL: TEST_REDIS, WEB_ORIGINS: 'https://web.test', GOOGLE_CLIENT_ID: 'cliente-de-prueba', GOOGLE_CLIENT_SECRET: 'secreto-de-prueba',
  RATE_LIMIT_PER_MINUTE: '100000', WEB_SERVER_KEY: 'clave-del-servidor-web-123', BUNNY_LIBRARY_ID: '123', BUNNY_TOKEN_KEY: 'clave',
  MEDIA_DIR: mkdtempSync(join(tmpdir(), 'athenea-')), MAX_IN_FLIGHT: '80',
  R2_ENDPOINT: 'https://r2.test', R2_BUCKET: 'b', R2_ACCESS_KEY_ID: 'id', R2_SECRET_ACCESS_KEY: 'secreto', R2_PUBLIC_URL: 'https://cdn.test',
});
