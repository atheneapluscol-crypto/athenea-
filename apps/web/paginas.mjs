import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { deserialize, serialize } from 'node:v8';
import { constants, zstdCompress, zstdDecompress } from 'node:zlib';
import controls from 'next/dist/server/lib/incremental-cache/shared-cache-controls.external.js';

/**
 * Dónde guarda Next las páginas ya hechas. Armar una cuesta 20 ms de procesador; entregarla guardada, uno.
 *  - En memoria, con tope: lo más visto, y también lo que no existe, que cualquiera puede inventar.
 *  - En disco, comprimidas y compartidas por todas las copias de la web: solo las que existen. Las 50.000 fichas caben en 1 GB
 *    y sobreviven a un reinicio. Cada versión publicada tiene su carpeta, porque sus páginas piden sus propios archivos.
 * Nada se borra al cambiar un producto: cada página sabe con qué se hizo, y aquí se sabe cuándo cambió cada cosa.
 */
const pack = promisify(zstdCompress), unpack = promisify(zstdDecompress);
const MEMORY_BYTES = 128 * 1024 * 1024;
const ASK_MS = 5_000, SWEEP_MS = 15 * 60_000;
/** Next recuerda para siempre la vigencia de cada dirección que le piden, exista o no. Cada página trae la suya: se puede olvidar. */
const lifetimes = controls.SharedCacheControls.cacheControls, MAX_LIFETIMES = 100_000;
const TAGS = 'x-next-cache-tags';
const ROOT = process.env.PAGES_DIR, BUILD = ROOT && readFileSync('.next/BUILD_ID', 'utf8'), DIR = ROOT && join(ROOT, BUILD);
const API = process.env.API_URL, KEY = process.env.WEB_SERVER_KEY;

/** En orden de uso: la primera es la que hace más tiempo nadie pide. */
const memory = new Map();
let bytes = 0;
/** Cuándo cambió cada cosa, según la API. */
const changed = new Map();
let asked = 0, asking, first;
/** Cuándo se empezó a armar cada página: lo que cambie mientras tanto también la deja vieja, aunque termine después. */
const started = new Map();
/** Páginas que se están armando ahora mismo, y desde cuándo. Las que pasan de medio minuto fallaron. */
const making = new Map();
const MAX_MAKING = 6;
function crowded(now) {
  for (const [key, since] of making) { if (now - since < 30_000) break; making.delete(key); }
  return making.size >= MAX_MAKING;
}

function forget(key) { bytes -= memory.get(key)?.size ?? 0; memory.delete(key); }
function keep(key, entry, size) {
  forget(key);
  memory.set(key, { ...entry, size }); bytes += size;
  for (const old of memory.keys()) { if (bytes <= MEMORY_BYTES) break; forget(old); }
}
const sizeOf = (value) => (!value ? 100 : value.kind === 'FETCH' ? value.data.body.length : 500 + (value.html?.length ?? 0) + (value.body?.length ?? 0) + (value.rscData?.length ?? 0) + [...value.segmentData?.values() ?? []].reduce((n, b) => n + b.length, 0));
const mark = (tag, at) => { if (at > (changed.get(tag) ?? 0)) changed.set(tag, at); };
const outdated = (tags, at) => [...tags, 'inicio'].some((tag) => (changed.get(tag) ?? 0) > at);
const fileOf = (key) => { const name = createHash('sha1').update(key).digest('hex'); return join(DIR, name.slice(0, 2), name.slice(2)); };

/** Pregunta a la API qué cambió. Los avisos hacen que sea al instante; esto cubre el que se perdió, y lo que pasó con la web apagada. */
function ask() {
  return asking ??= (async () => {
    const res = await fetch(`${API}/cambios?desde=${Math.max(0, asked - ASK_MS * 2)}`, { headers: { 'x-web-key': KEY }, cache: 'no-store', signal: AbortSignal.timeout(3_000) });
    if (!res.ok) throw new Error(String(res.status));
    const { now, changes } = await res.json();
    for (const [tag, at] of changes) mark(tag, at);
    asked = now;
  })().catch(() => undefined).finally(() => { asking = undefined; });
}

/** Las carpetas de versiones de antes. Al publicar, las otras copias las siguen usando un rato: no se quitan al encender. */
async function sweep(born) {
  for (const old of await readdir(ROOT)) if (old !== BUILD && (await stat(join(ROOT, old))).mtimeMs < born) await rm(join(ROOT, old), { recursive: true, force: true });
}

// Solo la web encendida, no la que se está compilando
if (DIR && API && KEY) {
  setInterval(ask, ASK_MS).unref();
  // Sin disco se sigue de memoria: la página no puede dejar de encender por eso
  await mkdir(DIR, { recursive: true }).catch((error) => console.error('Las páginas hechas no se podrán guardar en disco:', error.message));
  const born = Date.now();
  setTimeout(() => sweep(born).catch(() => undefined), SWEEP_MS).unref();
}

export default class Pages {
  /** @param {string} key @param {{ kind: string, tags?: string[], softTags?: string[] }} ctx */
  async get(key, { kind, tags = [], softTags = [] }) {
    if (DIR) await (first ??= ask());
    if (lifetimes.size > MAX_LIFETIMES) lifetimes.clear();
    const now = Date.now();
    const old = (entry) => outdated(kind === 'FETCH' ? [...tags, ...softTags] : String(entry.value?.headers?.[TAGS] ?? '').split(','), entry.lastModified);
    const fresh = (entry) => !old(entry) && now - entry.lastModified < ((entry.cacheControl ?? entry.value)?.revalidate || Infinity) * 1000;
    let entry = memory.get(key);
    if (entry) { memory.delete(key); memory.set(key, entry); }
    // La de aquí ya no sirve, pero otra copia pudo rehacerla
    if (DIR && kind === 'APP_PAGE' && !(entry && fresh(entry))) {
      const saved = await readFile(fileOf(key)).then(unpack).then(deserialize).catch(() => undefined);
      if (saved && !(entry?.lastModified >= saved.lastModified)) { entry = saved; keep(key, entry, sizeOf(entry.value)); }
    }
    if (entry && fresh(entry)) return entry;
    // Si de golpe cambia todo el catálogo con la página llena, se rehacen de a pocas y mientras tanto se muestra la de antes: nadie espera
    if (kind === 'APP_PAGE') { if (entry && crowded(now)) return entry; making.delete(key); making.set(key, now); }
    // Lo que se empezó hace rato y no terminó, falló: vale el intento de ahora
    if (!(now - started.get(key) < 30_000)) { if (started.size > 5_000) started.clear(); started.set(key, now); }
    // Vencida por tiempo se muestra mientras se rehace; si algo cambió, no
    return entry && !old(entry) ? entry : null;
  }

  async set(key, value, { cacheControl } = {}) {
    const entry = { value, lastModified: started.get(key) ?? Date.now(), cacheControl };
    started.delete(key); making.delete(key);
    keep(key, entry, sizeOf(value));
    if (!DIR || value?.kind !== 'APP_PAGE' || (value.status ?? 200) !== 200) return;
    // Primero con otro nombre: la otra copia nunca lee una página a medio escribir. Si el disco falla, se sigue de memoria
    const file = fileOf(key), draft = `${file}.${process.pid}-${Math.random().toString(36).slice(2)}`;
    try {
      await mkdir(join(file, '..'), { recursive: true });
      await writeFile(draft, await pack(serialize(entry), { params: { [constants.ZSTD_c_compressionLevel]: 3 } }));
      await rename(draft, file);
    } catch (error) { await rm(draft, { force: true }).catch(() => undefined); console.error('No se pudo guardar una página en disco:', error.message); }
  }

  /** Un aviso de la API. Va con la hora de aquí: basta con que lo hecho antes de este momento se rehaga. */
  async revalidateTag(tags) { for (const tag of [tags].flat()) mark(tag, Date.now()); }
  resetRequestCache() {}
}
