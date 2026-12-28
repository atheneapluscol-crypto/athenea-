import { Body, Controller, Delete, Get, HttpCode, Module, Param, Patch, Post, Query } from '@nestjs/common';
import { RouteConfig } from '@nestjs/platform-fastify';
import { ApplicantInput, MemberInput, ReferralPatch, ReferralQuery } from '@athenea/contracts';
import type { z } from 'zod';
import { Access, uuid, zod } from '../../platform/http.js';
import { SiteModule } from '../site/index.js';
import { TrainingModule } from '../training/index.js';
import { ApplicantsService } from './applicants.service.js';

@Controller('applicants')
class ApplicantsController {
  constructor(private readonly applicants: ApplicantsService) {}
  /** Una sala entera puede registrarse por la misma red. */
  @Post() @Access('public') @RouteConfig({ rateLimit: { max: 60, timeWindow: '1 minute' } }) @HttpCode(204)
  create(@Body(zod(ApplicantInput)) body: z.output<typeof ApplicantInput>) { return this.applicants.create(body); }
  /** Pocas por minuto: nadie debe poder probar cédulas para saber quién está. */
  @Post('known') @Access('public') @RouteConfig({ rateLimit: { max: 10, timeWindow: '1 minute' } }) @HttpCode(200)
  known(@Body(zod(MemberInput)) body: z.output<typeof MemberInput>) { return this.applicants.known(body); }
}

@Controller('admin/applicants') @Access('admin')
class AdminApplicantsController {
  constructor(private readonly applicants: ApplicantsService) {}
  @Get() list(@Query(zod(ReferralQuery)) query: z.output<typeof ReferralQuery>) { return this.applicants.list(query); }
  @Patch(':id') patch(@Param('id', uuid) id: string, @Body(zod(ReferralPatch)) body: z.output<typeof ReferralPatch>) { return this.applicants.setStatus(id, body); }
  @Delete(':id') @HttpCode(204) remove(@Param('id', uuid) id: string) { return this.applicants.remove(id); }
}

@Module({ imports: [SiteModule, TrainingModule], controllers: [ApplicantsController, AdminApplicantsController], providers: [ApplicantsService] })
export class ApplicantsModule {}
