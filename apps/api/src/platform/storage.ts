import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import type { ConfigValues } from './config.js';

export interface FileStorage { publicUrl: string; put(file: { key: string; body: Buffer }): Promise<void>; read(url: string): Promise<Buffer> | null }

/** La carpeta de este servidor donde viven fotos y guías. Sin configurarla, las imágenes se quedan donde estén. */
export function createStorage({ MEDIA_DIR, MEDIA_PUBLIC_URL }: Pick<ConfigValues, 'MEDIA_DIR' | 'MEDIA_PUBLIC_URL'>): FileStorage | null {
  if (!MEDIA_DIR || !MEDIA_PUBLIC_URL) return null;
  const dir = resolve(MEDIA_DIR), publicUrl = MEDIA_PUBLIC_URL.replace(/\/$/, '');
  return {
    publicUrl,
    async put({ key, body }) {
      const path = join(dir, key), draft = `${path}.${randomUUID()}.tmp`;
      await mkdir(dirname(path), { recursive: true });
      // Aparece completo o no aparece: nadie alcanza a pedir media imagen
      try { await writeFile(draft, body); await rename(draft, path); }
      // Con el disco lleno, los pedazos de cada intento lo llenarían más
      catch (error) { await rm(draft, { force: true }).catch(() => undefined); throw error; }
    },
    /** null si la dirección no es de aquí. */
    read(url) {
      const path = url.startsWith(`${publicUrl}/`) ? resolve(dir, url.slice(publicUrl.length + 1)) : '';
      return path.startsWith(dir + sep) ? readFile(path) : null;
    },
  };
}
