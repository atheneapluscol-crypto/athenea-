import { BadRequestException, Body, Controller, Get, HttpCode, Inject, Module, Param, Patch, Post, Query, Req as Request, Res } from '@nestjs/common';
import { RouteConfig } from '@nestjs/platform-fastify';
import {
  AdminLicenseChange,
  AdminLicenseInput,
  AdminOrderLinkInput,
  AdminOrderStatusInput,
  AdminSupportMessagesQuery,
  AdminSupportQuery,
  AdminSupportReplyInput,
  AdminSupportStatusInput,
  SupportClaimOrderInput,
  SupportMessageInput,
  SupportSessionInput,
  SupportSyncQuery,
  type SessionUser,
} from '@athenea/contracts';
import type { FastifyReply } from 'fastify';
import type { z } from 'zod';
import { CONFIG, type ConfigValues } from '../../platform/config.js';
import { Access, CurrentUser, uuid, zod, type Req } from '../../platform/http.js';
import { IdentityModule } from '../identity/index.js';
import { SUPPORT_UPLOAD_MAX_BYTES } from './attachments.js';
import { SUPPORT_COOKIE, SUPPORT_SESSION_DAYS, SupportService } from './support.service.js';

export { SUPPORT_COOKIE, SupportService };

async function readUpload(req: Req): Promise<{ file: { filename: string; mimetype: string; body: Buffer }; caption: string }> {
  if (!req.isMultipart()) throw new BadRequestException('Adjunta una imagen o un audio');
  const part = await req.file({ limits: { fileSize: SUPPORT_UPLOAD_MAX_BYTES, files: 1, fields: 1 } }).catch((err: { code?: string }) => {
    if (err?.code === 'FST_REQ_FILE_TOO_LARGE') throw new BadRequestException('El archivo supera el máximo permitido (5 MB)');
    return undefined;
  });
  if (!part) throw new BadRequestException('Falta el archivo');
  const body = await part.toBuffer().catch(() => {
    throw new BadRequestException('El archivo supera el máximo permitido (5 MB)');
  });
  const textField = part.fields?.text;
  const caption = textField && !Array.isArray(textField) && 'value' in textField ? String(textField.value ?? '').slice(0, 2_000) : '';
  return { file: { filename: part.filename, mimetype: part.mimetype, body }, caption };
}

@Controller('support')
class SupportController {
  constructor(private readonly support: SupportService, @Inject(CONFIG) private readonly config: ConfigValues) {}

  @Post('session') @HttpCode(200) @Access('public') @RouteConfig({ rateLimit: { max: 15, timeWindow: '1 minute' } })
  async open(
    @Body(zod(SupportSessionInput)) body: z.output<typeof SupportSessionInput>,
    @Request() req: Req,
    @Res({ passthrough: true }) res: FastifyReply,
  ) {
    const { token, session } = await this.support.openSession(body, req.ip, req.cookies[SUPPORT_COOKIE]);
    if (token) {
      res.setCookie(SUPPORT_COOKIE, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: this.config.NODE_ENV === 'production',
        path: '/',
        maxAge: SUPPORT_SESSION_DAYS * 86_400,
      });
    }
    return session;
  }

  @Get('me') @Access('public') @RouteConfig({ rateLimit: { max: 60, timeWindow: '1 minute' } })
  async me(@Request() req: Req) {
    const session = await this.support.me(req.cookies[SUPPORT_COOKIE]);
    return session ?? { active: false };
  }

  /** Con el chat cerrado: si ya le contestaron. */
  @Get('unread') @Access('public') @RouteConfig({ rateLimit: { max: 120, timeWindow: '1 minute' } })
  unread(@Request() req: Req) { return this.support.unread(req.cookies[SUPPORT_COOKIE]); }

  /** Muchos celulares comparten dirección, y cada chat abierto pregunta hasta 20 veces por minuto. Sin novedades solo toca Redis. */
  @Get('sync') @Access('public') @RouteConfig({ rateLimit: { max: 600, timeWindow: '1 minute' } })
  sync(@Request() req: Req, @Query(zod(SupportSyncQuery)) query: z.output<typeof SupportSyncQuery>) {
    return this.support.sync(req.cookies[SUPPORT_COOKIE], query.after, query.v);
  }

  @Post('messages') @HttpCode(200) @Access('public') @RouteConfig({ rateLimit: { max: 30, timeWindow: '1 minute' } })
  send(@Request() req: Req, @Body(zod(SupportMessageInput)) body: z.output<typeof SupportMessageInput>) {
    return this.support.sendUserMessage(req.cookies[SUPPORT_COOKIE], body.text);
  }

  @Post('messages/upload') @HttpCode(200) @Access('public') @RouteConfig({ rateLimit: { max: 20, timeWindow: '1 minute' } })
  async upload(@Request() req: Req) {
    const { file, caption } = await readUpload(req);
    return this.support.sendUserUpload(req.cookies[SUPPORT_COOKIE], file, caption);
  }

  @Get('attachments/:file') @Access('public') @RouteConfig({ rateLimit: { max: 120, timeWindow: '1 minute' } })
  async attachment(@Param('file') fileName: string, @Request() req: Req, @Res() res: FastifyReply) {
    const file = await this.support.readAttachment(fileName, req.cookies);
    res
      .header('Content-Type', file.mime)
      .header('X-Content-Type-Options', 'nosniff')
      .header('Cache-Control', 'private, max-age=86400')
      .header('Content-Disposition', 'inline')
      .send(file.body);
  }

  @Post('orders/claim') @HttpCode(200) @Access('public') @RouteConfig({ rateLimit: { max: 20, timeWindow: '1 minute' } })
  claim(@Request() req: Req, @Body(zod(SupportClaimOrderInput)) body: z.output<typeof SupportClaimOrderInput>) {
    return this.support.claimOrder(req.cookies[SUPPORT_COOKIE], body.idempotencyKey);
  }

  @Post('logout') @HttpCode(204) @Access('public') @RouteConfig({ rateLimit: { max: 30, timeWindow: '1 minute' } })
  async logout(@Request() req: Req, @Res({ passthrough: true }) res: FastifyReply) {
    await this.support.logout(req.cookies[SUPPORT_COOKIE]);
    res.clearCookie(SUPPORT_COOKIE, { path: '/' });
  }
}

@Controller('admin/support') @Access('admin')
class AdminSupportController {
  constructor(private readonly support: SupportService) {}

  @Get()
  list(@Query(zod(AdminSupportQuery)) query: z.output<typeof AdminSupportQuery>) {
    return this.support.listThreads(query);
  }

  @Get(':id')
  detail(@Param('id', uuid) id: string, @Query(zod(AdminSupportMessagesQuery)) query: z.output<typeof AdminSupportMessagesQuery>) {
    return this.support.getThread(id, query);
  }

  @Post(':id/reply') @HttpCode(200)
  reply(@Param('id', uuid) id: string, @Body(zod(AdminSupportReplyInput)) body: z.output<typeof AdminSupportReplyInput>, @CurrentUser() user: SessionUser) {
    return this.support.adminReply(id, body, user);
  }

  @Post(':id/upload') @HttpCode(200)
  async upload(@Param('id', uuid) id: string, @Request() req: Req, @CurrentUser() user: SessionUser) {
    const { file, caption } = await readUpload(req);
    return this.support.adminUpload(id, file, caption, user);
  }

  @Patch(':id/status')
  setStatus(@Param('id', uuid) id: string, @Body(zod(AdminSupportStatusInput)) body: z.output<typeof AdminSupportStatusInput>) {
    return this.support.setThreadStatus(id, body);
  }

  @Patch('orders/:orderId/status')
  setOrderStatus(@Param('orderId', uuid) orderId: string, @Body(zod(AdminOrderStatusInput)) body: z.output<typeof AdminOrderStatusInput>, @CurrentUser() user: SessionUser) {
    return this.support.updateOrderStatus(orderId, body, user);
  }

  @Post(':id/licenses')
  addLicense(@Param('id', uuid) id: string, @Body(zod(AdminLicenseInput)) body: z.output<typeof AdminLicenseInput>, @CurrentUser() user: SessionUser) {
    return this.support.addLicense(id, body, user);
  }

  @Patch('licenses/:licenseId')
  changeLicense(@Param('licenseId', uuid) id: string, @Body(zod(AdminLicenseChange)) body: z.output<typeof AdminLicenseChange>, @CurrentUser() user: SessionUser) {
    return this.support.changeLicense(id, body, user);
  }

  @Post(':id/orders/link') @HttpCode(200)
  linkOrder(@Param('id', uuid) id: string, @Body(zod(AdminOrderLinkInput)) body: z.output<typeof AdminOrderLinkInput>, @CurrentUser() user: SessionUser) {
    return this.support.linkOrderToThread(id, body, user);
  }
}

@Module({ imports: [IdentityModule], controllers: [SupportController, AdminSupportController], providers: [SupportService] })
export class SupportModule {}
