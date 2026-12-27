import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { AwsClient } from 'aws4fetch';
import type { ConfigValues } from '../../platform/config.js';
import type { PreparedFile } from './variants.js';

/** El nombre sale del contenido, así que el archivo no cambia nunca. */
export const FOREVER = 'public, max-age=31536000, immutable';

export interface ImageStorage { publicUrl: string; put(file: PreparedFile): Promise<void> }

/** R2 si está configurado; si no, una carpeta. Sin ninguno de los dos, las imágenes se quedan donde estén. */
export function createStorage(config: ConfigValues, send: typeof fetch = fetch): ImageStorage | null {
  const { R2_ENDPOINT: endpoint, R2_BUCKET: bucket, R2_ACCESS_KEY_ID: accessKeyId, R2_SECRET_ACCESS_KEY: secretAccessKey, R2_PUBLIC_URL: r2Url, MEDIA_DIR: dir, MEDIA_PUBLIC_URL: dirUrl } = config;
  if (endpoint && bucket && accessKeyId && secretAccessKey && r2Url) {
    const client = new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto' });
    return {
      publicUrl: r2Url.replace(/\/$/, ''),
      async put({ key, body, contentType }) {
        const signed = await client.sign(`${endpoint.replace(/\/$/, '')}/${bucket}/${key}`, { method: 'PUT', body: new Uint8Array(body), headers: { 'content-type': contentType, 'cache-control': FOREVER } });
        const res = await send(signed, { signal: AbortSignal.timeout(30_000) });
        if (!res.ok) throw new Error(`El almacenamiento respondió ${res.status}`);
      },
    };
  }
  if (dir && dirUrl) {
    return {
      publicUrl: dirUrl.replace(/\/$/, ''),
      async put({ key, body }) {
        const path = join(dir, key), draft = `${path}.${process.pid}.tmp`;
        await mkdir(dirname(path), { recursive: true });
        // Aparece completo o no aparece: nadie alcanza a pedir media imagen
        await writeFile(draft, body);
        await rename(draft, path);
      },
    };
  }
  return null;
}
