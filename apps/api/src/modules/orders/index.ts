import { Body, Controller, Get, Module, Post, Query } from '@nestjs/common';
import { RouteConfig } from '@nestjs/platform-fastify';
import { OrderInput, OrderQuery, TopQuery, TrendQuery } from '@athenea/contracts';
import type { z } from 'zod';
import { Access, zod } from '../../platform/http.js';
import { CatalogModule } from '../catalog/index.js';
import { DaysCounter } from './days.js';
import { OrdersService } from './orders.service.js';

export { DaysCounter, OrdersService };

@Controller('orders')
class OrdersController {
  constructor(private readonly orders: OrdersService) {}
  @Post() @Access('public') @RouteConfig({ rateLimit: { max: 60, timeWindow: '1 minute' } })
  create(@Body(zod(OrderInput)) body: z.output<typeof OrderInput>) { return this.orders.create(body); }
}

@Controller('admin/orders') @Access('admin')
class AdminOrdersController {
  constructor(private readonly orders: OrdersService) {}
  @Get() list(@Query(zod(OrderQuery)) query: z.output<typeof OrderQuery>) { return this.orders.list(query); }
  @Get('top') top(@Query(zod(TopQuery)) { period }: z.output<typeof TopQuery>) { return this.orders.top(period); }
  @Get('trend') trend(@Query(zod(TrendQuery)) { by }: z.output<typeof TrendQuery>) { return this.orders.trend(by); }
}

@Module({ imports: [CatalogModule], controllers: [OrdersController, AdminOrdersController], providers: [OrdersService], exports: [OrdersService] })
export class OrdersModule {}
