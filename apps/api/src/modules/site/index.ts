import { Body, Controller, Get, Header, Module, Param, Put } from '@nestjs/common';
import { SiteSettings, type SiteKey } from '@athenea/contracts';
import { z } from 'zod';
import { Access, JSON_TYPE, PUBLIC_CACHE, zod } from '../../platform/http.js';
import { SiteService } from './site.service.js';

const Key = z.enum(Object.keys(SiteSettings) as [SiteKey, ...SiteKey[]]);

@Controller('site')
class SiteController {
  constructor(private readonly site: SiteService) {}
  @Get() @Access('public') @Header('content-type', JSON_TYPE) @Header('cache-control', PUBLIC_CACHE)
  all() { return this.site.contentJson(); }
}

@Controller('admin/site') @Access('admin')
class AdminSiteController {
  constructor(private readonly site: SiteService) {}
  @Put(':key')
  set(@Param('key', zod(Key)) key: SiteKey, @Body() body: unknown) {
    return this.site.set(key, zod(SiteSettings[key]).transform(body));
  }
}

@Module({ controllers: [SiteController, AdminSiteController], providers: [SiteService], exports: [SiteService] })
export class SiteModule {}
export { SiteService };
