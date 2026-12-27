import { Body, Controller, Delete, Get, HttpCode, Module, Param, Patch, Post, Put, Query, Req as Request, Res, UnauthorizedException } from '@nestjs/common';
import { AdminProductQuery, BulkProductPatch, CategoryInput, ProductInput, ProductQuery } from '@athenea/contracts';
import type { FastifyReply } from 'fastify';
import type { z } from 'zod';
import { Access, JSON_TYPE, PUBLIC_CACHE, slugParam, uuid, zod, type Req } from '../../platform/http.js';
import { SiteModule, SiteService } from '../site/index.js';
import { CatalogWriteService } from './catalog-write.service.js';
import { CatalogService } from './catalog.service.js';

@Controller('catalog') @Access('optional')
class CatalogController {
  constructor(private readonly catalog: CatalogService, private readonly site: SiteService) {}

  @Get('categories')
  async categories(@Request() req: Req, @Res({ passthrough: true }) res: FastifyReply) {
    await this.allow(req, res);
    return this.catalog.categoriesJson();
  }
  @Get('products')
  async products(@Query(zod(ProductQuery)) query: z.output<typeof ProductQuery>, @Request() req: Req, @Res({ passthrough: true }) res: FastifyReply) {
    await this.allow(req, res);
    return this.catalog.productsJson(query);
  }
  @Get('products/:slug')
  async product(@Param('slug', slugParam) slug: string, @Request() req: Req, @Res({ passthrough: true }) res: FastifyReply) {
    await this.allow(req, res);
    return this.catalog.productJson(slug);
  }

  /** El dueño decide desde el panel si el catálogo es público o solo para distribuidores. */
  private async allow(req: Req, res: FastifyReply) {
    const { mode } = await this.site.get('catalogAccess');
    res.header('content-type', JSON_TYPE);
    if (mode === 'public') return void res.header('cache-control', PUBLIC_CACHE);
    res.header('cache-control', 'private, no-store');
    if (!req.user) throw new UnauthorizedException('Inicia sesión para ver el catálogo');
  }
}

@Controller('admin/catalog') @Access('admin')
class AdminCatalogController {
  constructor(private readonly catalog: CatalogWriteService) {}
  @Get('products') list(@Query(zod(AdminProductQuery)) query: z.output<typeof AdminProductQuery>) { return this.catalog.list(query); }
  @Get('products/:id') get(@Param('id', uuid) id: string) { return this.catalog.get(id); }
  @Post('products') create(@Body(zod(ProductInput)) body: z.output<typeof ProductInput>) { return this.catalog.create(body); }
  @Patch('products') patchMany(@Body(zod(BulkProductPatch)) body: z.output<typeof BulkProductPatch>) { return this.catalog.patchMany(body); }
  @Put('products/:id') update(@Param('id', uuid) id: string, @Body(zod(ProductInput)) body: z.output<typeof ProductInput>) { return this.catalog.update(id, body); }
  @Delete('products/:id') @HttpCode(204) remove(@Param('id', uuid) id: string) { return this.catalog.remove(id); }
  @Get('categories') categories() { return this.catalog.listCategories(); }
  @Post('categories') createCategory(@Body(zod(CategoryInput)) body: z.output<typeof CategoryInput>) { return this.catalog.createCategory(body); }
  @Put('categories/:id') updateCategory(@Param('id', uuid) id: string, @Body(zod(CategoryInput)) body: z.output<typeof CategoryInput>) { return this.catalog.updateCategory(id, body); }
  @Delete('categories/:id') @HttpCode(204) removeCategory(@Param('id', uuid) id: string) { return this.catalog.removeCategory(id); }
}

@Module({
  imports: [SiteModule],
  controllers: [CatalogController, AdminCatalogController],
  providers: [CatalogService, CatalogWriteService],
  exports: [CatalogService, CatalogWriteService],
})
export class CatalogModule {}
export { CatalogService, CatalogWriteService };
export { pathKey, type BulkColumns, type BulkProduct } from './catalog-write.service.js';
