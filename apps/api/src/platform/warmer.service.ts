import { setTimeout as sleep } from 'node:timers/promises';
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { SORTS } from '@athenea/contracts/orden';
import type { Redis } from 'ioredis';
import { CHANGES, REDIS } from './cache.service.js';
import { CONFIG, type ConfigValues } from './config.js';

/** Entre una página y la siguiente. Hecha de nuevo, una cuesta 15 ms de procesador: así ocupa menos de medio núcleo, y 50.000 toman media hora. */
const PAUSE_MS = 20;
/** Si una se demora más que esto es que hay gente: primero ellos. */
const BUSY_MS = 120;
const LOOK_EVERY_MS = 30_000;
const ROUND_EVERY_MS = 3 * 3_600_000;
/** Cuántas páginas de cada lista. De ahí en adelante casi nadie llega, y se hace cuando la piden. */
const LIST_PAGES = 5;
const OTHER_ORDERS = Object.values(SORTS).filter((s) => s !== SORTS.default).map((s) => `/${s.slug}/1`);

/**
 * En el proceso de tareas. Recorre el mapa del sitio y pide cada página, sin afán: así la primera persona que abre una
 * ficha la encuentra hecha. Vuelve a empezar cuando se publica otra versión o cambia todo el catálogo; si no, cada tres horas.
 */
@Injectable()
export class WarmerService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger(WarmerService.name);
  private readonly web: string | undefined;
  private readonly stop = new AbortController();
  constructor(@Inject(REDIS) private readonly redis: Redis, @Inject(CONFIG) config: ConfigValues) { this.web = config.WEB_URL[0]; }
  onApplicationBootstrap() { if (this.web) void this.run(); }
  onModuleDestroy() { this.stop.abort(); }

  private async run() {
    for (let done: string | undefined, at = 0; !this.stop.signal.aborted; await this.rest(LOOK_EVERY_MS)) {
      const state = await this.state();
      if (!state || (state === done && Date.now() - at < ROUND_EVERY_MS)) continue;
      const start = Date.now(), pages = await this.round(state).catch(() => undefined);
      if (!pages) continue;
      done = state; at = Date.now();
      this.log.log(`Páginas listas: ${pages}, en ${Math.round((at - start) / 60_000)} min`);
    }
  }

  /** Una vuelta entera, o nada si a mitad de camino cambió la versión o el catálogo: lo recorrido ya no sirve. */
  async round(state: string): Promise<number | undefined> {
    let pages = 0;
    for await (const path of this.paths()) {
      if (this.stop.signal.aborted || (++pages % 200 === 0 && await this.state() !== state)) return undefined;
    }
    return pages;
  }

  /** La versión de la web y la última vez que cambió todo el catálogo. Nada, si la web no contesta. */
  async state(): Promise<string | undefined> {
    const [version, changed] = await Promise.all([this.get('/version').catch(() => undefined), this.redis.zscore(CHANGES, 'catalog').catch(() => null)]);
    return version && `${version} ${changed}`;
  }

  /** Lo que dice el mapa del sitio, ya pedido. De una lista, también sus otros órdenes y las páginas que siguen. */
  private async *paths(): AsyncGenerator<string> {
    const links = async (path: string) => [...(await this.get(path) ?? '').matchAll(/<loc>https?:\/\/[^/<]+([^<]*)/g)].map((m) => m[1] || '/');
    for (const part of await links('/sitemap.xml')) for (const listed of await links(part)) for (const order of /^\/(catalogo|categoria\/[^/]+)$/.test(listed) ? ['', ...OTHER_ORDERS] : ['']) {
      const first = listed + order;
      for (let path: string | undefined = first, n = 1; path && n <= LIST_PAGES; n++) {
        const start = performance.now(), html: string = await this.get(path) ?? '', took = performance.now() - start;
        yield path;
        await this.rest(took > BUSY_MS ? took * 10 : PAUSE_MS);
        path = /<a\b(?=[^>]*\brel="next")[^>]*\bhref="([^"]+)"/.exec(html)?.[1];
      }
    }
  }

  /** Nada, si la página no está o la web no contesta. Una que se corta a la mitad sí es un error: sin ella no se sabe qué seguía, y la vuelta se repite. */
  private get(path: string) {
    return fetch(this.web + path, { signal: AbortSignal.any([this.stop.signal, AbortSignal.timeout(10_000)]) }).then((res) => (res.ok ? res.text() : undefined), () => undefined);
  }
  private rest(ms: number) { return sleep(ms, undefined, { signal: this.stop.signal }).catch(() => undefined); }
}
