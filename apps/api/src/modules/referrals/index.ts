import { Body, Controller, Delete, Get, HttpCode, Module, Param, Patch, Post, Query } from '@nestjs/common';
import { RouteConfig } from '@nestjs/platform-fastify';
import { ReferralInput, ReferralPatch, ReferralQuery } from '@athenea/contracts';
import type { z } from 'zod';
import { Access, uuid, zod } from '../../platform/http.js';
import { SiteModule } from '../site/index.js';
import { ReferralsService } from './referrals.service.js';

@Controller('referrals')
class ReferralsController {
  constructor(private readonly referrals: ReferralsService) {}
  @Post() @Access('public') @RouteConfig({ rateLimit: { max: 20, timeWindow: '1 minute' } })
  create(@Body(zod(ReferralInput)) body: z.output<typeof ReferralInput>) { return this.referrals.create(body); }
}

@Controller('admin/referrals') @Access('admin')
class AdminReferralsController {
  constructor(private readonly referrals: ReferralsService) {}
  @Get() list(@Query(zod(ReferralQuery)) query: z.output<typeof ReferralQuery>) { return this.referrals.list(query); }
  @Patch(':id') patch(@Param('id', uuid) id: string, @Body(zod(ReferralPatch)) body: z.output<typeof ReferralPatch>) { return this.referrals.setStatus(id, body); }
  @Delete(':id') @HttpCode(204) remove(@Param('id', uuid) id: string) { return this.referrals.remove(id); }
}

@Module({ imports: [SiteModule], controllers: [ReferralsController, AdminReferralsController], providers: [ReferralsService] })
export class ReferralsModule {}
