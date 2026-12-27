import { Body, Controller, Get, HttpCode, Inject, Param, Patch, Post, Query, Req as Request, Res } from '@nestjs/common';
import { RouteConfig } from '@nestjs/platform-fastify';
import { ChangePasswordInput, LoginInput, RegisterInput, ResetPasswordInput, UserPatch, UserQuery, type SessionUser } from '@athenea/contracts';
import type { FastifyReply } from 'fastify';
import type { z } from 'zod';
import { CONFIG, type ConfigValues } from '../../platform/config.js';
import { Access, CurrentUser, uuid, zod, type Req } from '../../platform/http.js';
import { SESSION_COOKIE } from './access.guard.js';
import { AuthService, SESSION_DAYS } from './auth.service.js';

// Holgado a propósito: en redes móviles colombianas mucha gente comparte la misma IP
const AUTH_LIMIT = { rateLimit: { max: 30, timeWindow: '1 minute' } };

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, @Inject(CONFIG) private readonly config: ConfigValues) {}

  @Post('register') @Access('public') @RouteConfig(AUTH_LIMIT)
  async register(@Body(zod(RegisterInput)) body: z.output<typeof RegisterInput>, @Request() req: Req, @Res({ passthrough: true }) res: FastifyReply) {
    const { user, token } = await this.auth.register(body, req.ip);
    this.setCookie(res, token);
    return user;
  }

  @Post('login') @HttpCode(200) @Access('public') @RouteConfig(AUTH_LIMIT)
  async login(@Body(zod(LoginInput)) body: z.output<typeof LoginInput>, @Res({ passthrough: true }) res: FastifyReply) {
    const { user, token } = await this.auth.login(body);
    this.setCookie(res, token);
    return user;
  }

  @Post('logout') @HttpCode(204) @Access('public')
  async logout(@Request() req: Req, @Res({ passthrough: true }) res: FastifyReply) {
    const token = req.cookies[SESSION_COOKIE];
    if (token) await this.auth.logout(token);
    res.clearCookie(SESSION_COOKIE, { path: '/' });
  }

  @Post('reset-password') @HttpCode(204) @Access('public') @RouteConfig(AUTH_LIMIT)
  reset(@Body(zod(ResetPasswordInput)) body: z.output<typeof ResetPasswordInput>) { return this.auth.resetPassword(body); }

  @Post('password') @HttpCode(204) @RouteConfig(AUTH_LIMIT)
  async password(@CurrentUser() user: SessionUser, @Body(zod(ChangePasswordInput)) body: z.output<typeof ChangePasswordInput>, @Res({ passthrough: true }) res: FastifyReply) {
    this.setCookie(res, await this.auth.changePassword(user.id, body));
  }

  @Get('me')
  me(@CurrentUser() user: SessionUser) { return user; }

  private setCookie(res: FastifyReply, token: string) {
    res.setCookie(SESSION_COOKIE, token, {
      path: '/', httpOnly: true, sameSite: 'lax', secure: this.config.NODE_ENV === 'production', maxAge: SESSION_DAYS * 86_400,
    });
  }
}

@Controller('admin/users') @Access('admin')
export class AdminUsersController {
  constructor(private readonly auth: AuthService) {}
  @Get() list(@Query(zod(UserQuery)) query: z.output<typeof UserQuery>) { return this.auth.listUsers(query); }
  @Patch(':id') update(@CurrentUser() actor: SessionUser, @Param('id', uuid) id: string, @Body(zod(UserPatch)) body: z.output<typeof UserPatch>) {
    return this.auth.updateUser(actor.id, id, body);
  }
  @Post(':id/reset-link') reset(@Param('id', uuid) id: string) { return this.auth.createReset(id); }
}
