import { UploadInput, type PhotoMatch } from '@athenea/contracts';
import { ApiError } from './api';

/** Unas fotos con el producto al que van, en su orden. */
export interface Group { sku: string; files: File[] }
export interface Batch { groups: Group[]; /** Su nombre no es de ningún producto. */ lost: string[]; /** No es una foto que se pueda subir, o pesa de más. */ wrong: string[] }

/** De cada producto caben 12. */
const MOST = 12;
export const isPhoto = (f: { type: string; size: number }) => f.type.startsWith('image/') && UploadInput.safeParse({ contentType: f.type, size: f.size }).success;

/** `found`: de qué producto es cada una, en el mismo orden que `files`. */
export function sort(files: File[], found: PhotoMatch[], wrong: string[] = []): Batch {
  const bySku = new Map<string, { file: File; at: number }[]>(), lost: string[] = [];
  files.forEach((file, i) => { const own = found[i]; if (!own) lost.push(file.name); else bySku.set(own.sku, [...(bySku.get(own.sku) ?? []), { file, at: own.at }]); });
  return { lost, wrong, groups: [...bySku].map(([sku, list]) => ({ sku, files: list.toSorted((a, b) => a.at - b.at || a.file.name.localeCompare(b.file.name, 'es', { numeric: true })).slice(0, MOST).map((l) => l.file) })) };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Un tropiezo de la red, o el servidor pidiendo ir más despacio, no echa a perder una tanda de cientos. */
export async function patient<T>(run: () => Promise<T>, waits = [1_000, 5_000, 20_000]): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await run(); } catch (error) {
      const again = error instanceof ApiError && (error.status === 0 || error.status === 429 || error.status >= 500);
      if (!again || i >= waits.length) throw error;
      await wait(waits[i]!);
    }
  }
}

const AT_ONCE = 4, PER_SAVE = 20;
/** Sube las fotos de varios productos a la vez y las va guardando por tandas: si se corta, lo que ya subió queda puesto. Devuelve los que no se pudieron. */
export async function uploadAll(groups: Group[], { upload, save, step, stopped }: { upload: (file: File) => Promise<string>; save: (items: { sku: string; imageUrls: string[] }[]) => Promise<unknown>; step: (photos: number) => void; stopped: () => boolean }): Promise<{ done: number; failed: string[] }> {
  const queue = [...groups], ready: { sku: string; imageUrls: string[] }[] = [], failed: string[] = [];
  let done = 0;
  const flush = async (least: number) => {
    while (ready.length >= least && ready.length) {
      const items = ready.splice(0, PER_SAVE);
      try { await patient(() => save(items)); done += items.length; } catch { failed.push(...items.map((i) => i.sku)); }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let group = queue.shift(); group && !stopped(); group = queue.shift()) {
      const { sku, files } = group, imageUrls: string[] = [];
      try { for (const file of files) { imageUrls.push(await patient(() => upload(file))); step(1); } ready.push({ sku, imageUrls }); } catch { failed.push(sku); }
      await flush(PER_SAVE);
    }
  }));
  await flush(1);
  return { done, failed };
}
