import { Injectable } from '@nestjs/common';
import { SiteSettings, type SiteKey, type SiteValue } from '@athenea/contracts';
import type { Prisma } from '../../generated/prisma/client.js';
import { CacheService } from '../../platform/cache.service.js';
import { PrismaService } from '../../platform/prisma.service.js';
import { SITE_DEFAULTS } from './defaults.js';

export type SiteContent = { [K in SiteKey]: SiteValue<K> };

@Injectable()
export class SiteService {
  constructor(private readonly db: PrismaService, private readonly cache: CacheService) {}

  contentJson(): Promise<string> {
    return this.cache.json('site', 'all', async () => {
      const rows = await this.db.siteSetting.findMany();
      return { ...SITE_DEFAULTS, ...Object.fromEntries(rows.filter((r) => r.key in SiteSettings).map((r) => [r.key, r.value])) };
    });
  }

  async get<K extends SiteKey>(key: K): Promise<SiteValue<K>> {
    return (JSON.parse(await this.contentJson()) as SiteContent)[key];
  }

  async set(key: SiteKey, value: unknown) {
    const json = value as Prisma.InputJsonValue;
    const row = await this.db.siteSetting.upsert({ where: { key }, create: { key, value: json }, update: { value: json } });
    await this.cache.invalidate('site');
    return row.value;
  }

  // ---- Imágenes ----
  async imageUrls() {
    const { bannerUrl, bannerMobileUrl, logoUrl } = await this.get('hero');
    return [bannerUrl, bannerMobileUrl, logoUrl].filter((url) => url !== null);
  }
  async replaceImages(urls: Map<string, string>) {
    const changed = await this.db.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<{ value: SiteValue<'hero'> }[]>`SELECT value FROM site_settings WHERE key = 'hero' FOR UPDATE`;
      if (!row) return false;
      const own = (url: string | null) => (url && urls.get(url)) ?? url;
      const next = { ...row.value, bannerUrl: own(row.value.bannerUrl), bannerMobileUrl: own(row.value.bannerMobileUrl), logoUrl: own(row.value.logoUrl) };
      if (JSON.stringify(next) === JSON.stringify(row.value)) return false;
      await tx.siteSetting.update({ where: { key: 'hero' }, data: { value: next } });
      return true;
    });
    if (changed) await this.cache.invalidate('site');
  }
}
