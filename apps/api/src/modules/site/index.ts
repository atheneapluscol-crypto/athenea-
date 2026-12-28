import { Controller, Get, Header, Module } from '@nestjs/common';
import { CONTENT } from '@athenea/contracts/contenido';
import { Access, JSON_TYPE, PUBLIC_CACHE } from '../../platform/http.js';

const BODY = JSON.stringify(CONTENT);

@Controller('site')
class SiteController {
  @Get() @Access('public') @Header('content-type', JSON_TYPE) @Header('cache-control', PUBLIC_CACHE)
  all() { return BODY; }
}

@Module({ controllers: [SiteController] })
export class SiteModule {}
