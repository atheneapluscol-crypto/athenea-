import { Body, Controller, Delete, Get, Header, HttpCode, Module, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { AdminProductQuery, BulkProductPatch, CatalogPhotos, CategoryInput, CategoryOrder, ProductInput, ProductQuery, ProductSave, ReviewInput, type SessionUser } from '@athenea/contracts';
import { z } from 'zod';
import { Access, CurrentUser, JSON_TYPE, PUBLIC_CACHE, slugParam, uuid, zod } from '../../platform/http.js';
import { CatalogWriteService } from './catalog-write.service.js';
import { CatalogService } from './catalog.service.js';

@Controller('catalog') @Access('public')
class CatalogController {
  constructor(private readonly catalog: CatalogService) {}
  @Get('categories') @Header('content-type', JSON_TYPE) @Header('cache-control', PUBLIC_CACHE)
  categories() { return this.catalog.categoriesJson(); }
  @Get('products') @Header('content-type', JSON_TYPE) @Header('cache-control', PUBLIC_CACHE)
  products(@Query(zod(ProductQuery)) query: z.output<typeof ProductQuery>) { return this.catalog.productsJson(query); }
  @Get('slugs/:part') @Header('content-type', JSON_TYPE)
  slugs(@Param('part', zod(z.coerce.number().int().min(0).max(99))) part: number) { return this.catalog.slugsJson(part); }
  @Get('products/:slug') @Header('content-type', JSON_TYPE) @Header('cache-control', PUBLIC_CACHE)
  product(@Param('slug', slugParam) slug: string) { return this.catalog.productJson(slug); }
}

@Controller('admin/catalog') @Access('admin')
class AdminCatalogController {
  constructor(private readonly catalog: CatalogWriteService) {}
  @Get('products') list(@Query(zod(AdminProductQuery)) query: z.output<typeof AdminProductQuery>) { return this.catalog.list(query); }
  @Get('products/:id') get(@Param('id', uuid) id: string) { return this.catalog.get(id); }
  @Post('products') create(@Body(zod(ProductInput)) body: z.output<typeof ProductInput>, @CurrentUser() user: SessionUser) { return this.catalog.create(body, user.name); }
  @Patch('products') patchMany(@Body(zod(BulkProductPatch)) body: z.output<typeof BulkProductPatch>, @CurrentUser() user: SessionUser) { return this.catalog.patchMany(body, user.name); }
  @Put('products/:id') update(@Param('id', uuid) id: string, @Body(zod(ProductSave)) body: z.output<typeof ProductSave>, @CurrentUser() user: SessionUser) { return this.catalog.update(id, body, user.name); }
  @Put('products/:id/review') review(@Param('id', uuid) id: string, @Body(zod(ReviewInput)) { reviewed }: z.output<typeof ReviewInput>, @CurrentUser() user: SessionUser) { return this.catalog.review(id, reviewed, user.name); }
  @Delete('products/:id') @HttpCode(204) remove(@Param('id', uuid) id: string) { return this.catalog.remove(id); }
  @Put('photos') photos(@Body(zod(CatalogPhotos)) { items }: z.output<typeof CatalogPhotos>, @CurrentUser() user: SessionUser) { return this.catalog.addPhotos(items, user.name); }
  @Get('categories') categories() { return this.catalog.listCategories(); }
  @Post('categories') createCategory(@Body(zod(CategoryInput)) body: z.output<typeof CategoryInput>) { return this.catalog.createCategory(body); }
  @Put('categories/order') @HttpCode(204) orderCategories(@Body(zod(CategoryOrder)) body: z.output<typeof CategoryOrder>) { return this.catalog.orderCategories(body); }
  @Put('categories/:id') updateCategory(@Param('id', uuid) id: string, @Body(zod(CategoryInput)) body: z.output<typeof CategoryInput>) { return this.catalog.updateCategory(id, body); }
  @Delete('categories/:id') @HttpCode(204) removeCategory(@Param('id', uuid) id: string) { return this.catalog.removeCategory(id); }
}

@Module({
  controllers: [CatalogController, AdminCatalogController],
  providers: [CatalogService, CatalogWriteService],
  exports: [CatalogService, CatalogWriteService],
})
export class CatalogModule {}
export { CatalogService, CatalogWriteService };
export type { BulkColumns, BulkProduct, OptionEdit } from './catalog-write.service.js';
export type { BulkOption, SavedOption } from './options.js';
