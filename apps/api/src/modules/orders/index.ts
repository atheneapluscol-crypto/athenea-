import { Body, Controller, Get, Module, Param, Patch, Post, Query } from '@nestjs/common';
import { RouteConfig } from '@nestjs/platform-fastify';
import { OrderInput, OrderPatch, OrderQuery, type SessionUser } from '@athenea/contracts';
import type { z } from 'zod';
import { Access, CurrentUser, uuid, zod } from '../../platform/http.js';
import { CatalogModule } from '../catalog/index.js';
import { SiteModule } from '../site/index.js';
import { OrdersService } from './orders.service.js';

@Controller('orders')
class OrdersController {
  constructor(private readonly orders: OrdersService) {}
  @Post() @Access('optional') @RouteConfig({ rateLimit: { max: 60, timeWindow: '1 minute' } })
  create(@Body(zod(OrderInput)) body: z.output<typeof OrderInput>, @CurrentUser() user?: SessionUser) { return this.orders.create(body, user); }
  @Get('mine') mine(@Query(zod(OrderQuery)) query: z.output<typeof OrderQuery>, @CurrentUser() user: SessionUser) { return this.orders.list(query, user.id); }
}

@Controller('admin/orders') @Access('admin')
class AdminOrdersController {
  constructor(private readonly orders: OrdersService) {}
  @Get() list(@Query(zod(OrderQuery)) query: z.output<typeof OrderQuery>) { return this.orders.list(query); }
  @Patch(':id') patch(@Param('id', uuid) id: string, @Body(zod(OrderPatch)) body: z.output<typeof OrderPatch>) { return this.orders.setStatus(id, body.status); }
}

@Module({ imports: [CatalogModule, SiteModule], controllers: [OrdersController, AdminOrdersController], providers: [OrdersService] })
export class OrdersModule {}
