import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import type { ConfigValues } from '../../src/platform/config.js';
import { OffsiteService } from '../../src/platform/offsite.service.js';

/** Un depósito que guarda lo que le llega, y que se puede romper. */
const kept = new Map<string, string>(), dir = mkdtempSync(join(tmpdir(), 'respaldos-'));
let store: Server, broken = false, config: ConfigValues;
beforeAll(async () => {
  store = createServer((req, res) => { void req.toArray().then((parts) => {
    if (broken || !req.headers.authorization?.startsWith('AWS4-HMAC-SHA256 Credential=id/')) return res.writeHead(403).end();
    if (req.method === 'PUT') { kept.set(req.url!, String(Buffer.concat(parts))); return res.end(); }
    const body = kept.get(req.url!);
    return body === undefined ? res.writeHead(404).end() : res.writeHead(200, { 'content-length': body.length }).end();
  }); });
  await new Promise<void>((r) => store.listen(0, '127.0.0.1', r));
  config = { BACKUP_DIR: dir, R2_ENDPOINT: `http://127.0.0.1:${(store.address() as AddressInfo).port}/`, R2_BACKUP_BUCKET: 'copias', R2_BACKUP_KEY_ID: 'id', R2_BACKUP_SECRET: 'secreto' } as ConfigValues;
});
beforeEach(() => { broken = false; });
afterAll(() => { store.closeAllConnections(); store.close(); });

it('lleva la última copia terminada, una sola vez', async () => {
  for (const [name, body] of [['athenea-2027-01-01-0300.dump', 'vieja'], ['athenea-2027-01-02-0300.dump', 'nueva'], ['en-curso', 'a medias'], ['antes-de-abc.dump', 'otra']]) writeFileSync(join(dir, name!), body!);
  const one = new OffsiteService(config);
  expect(await one.run()).toBe('athenea-2027-01-02-0300.dump');
  expect([...kept]).toEqual([['/copias/athenea-2027-01-02-0300.dump', 'nueva']]);
  expect(await one.run()).toBeUndefined();
});
it('si allá quedó recortada, la vuelve a enviar; si no la reciben, se sabe', async () => {
  kept.set('/copias/athenea-2027-01-02-0300.dump', 'nu');
  expect(await new OffsiteService(config).run()).toBe('athenea-2027-01-02-0300.dump');
  kept.clear(); broken = true;
  await expect(new OffsiteService(config).run()).rejects.toThrow('403');
});
it('sin configurar no hace nada', async () => expect(await new OffsiteService({ ...config, R2_BACKUP_BUCKET: undefined }).run()).toBeUndefined());
