import { Body, Controller, Delete, Get, HttpCode, Inject, Logger, NotFoundException, Post, Query, Req as Request, Res } from '@nestjs/common';
import { RouteConfig } from '@nestjs/platform-fastify';
import { ChangePasswordInput, LoginInput, ResetPasswordInput, type AuthOptions, type GoogleProblem, type SessionUser } from '@athenea/contracts';
import type { FastifyReply } from 'fastify';
import type { z } from 'zod';
import { CONFIG, type ConfigValues } from '../../platform/config.js';
import { Access, CurrentUser, zod, type Req } from '../../platform/http.js';
import { SESSION_COOKIE } from './access.guard.js';
import { AuthService, SESSION_DAYS } from './auth.service.js';
import { Trip, arrive, leave, type GoogleClient } from './google.js';

const TRIP_COOKIE = 'athenea_google', TRIP_SECONDS = 600;
/** Solo direcciones del panel: un enlace manipulado no puede llevar a otro sitio. */
const inPanel = (to: unknown) => (typeof to === 'string' && /^\/panel(\/(?!\/)|\?|$)/.test(to) ? to : '/panel');
const AUTH_LIMIT = { rateLimit: { max: 30, timeWindow: '1 minute' } };

@Controller('auth')
export class AuthController {
  private readonly log = new Logger('Google');
  constructor(private readonly auth: AuthService, @Inject(CONFIG) private readonly config: ConfigValues) {}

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

  @Get('options') @Access('public')
  options(): AuthOptions { return { google: Boolean(this.google()) }; }

  @Get('google') @Access('public') @RouteConfig(AUTH_LIMIT)
  start(@Query('volver') to: unknown, @Res() res: FastifyReply) { return res.redirect(this.depart(res, inPanel(to), false), 302); }

  /** Dejar conectada una cuenta de Google con otro correo. Por POST: otra web no puede pedirlo a nombre del dueño. */
  @Post('google') @HttpCode(200) @RouteConfig(AUTH_LIMIT)
  link(@Res({ passthrough: true }) res: FastifyReply) { return { url: this.depart(res, '/panel', true) }; }

  @Delete('google') @HttpCode(204)
  unlink(@CurrentUser() user: SessionUser) { return this.auth.linkGoogle(user.id, null); }

  @Get('google/callback') @Access('public') @RouteConfig(AUTH_LIMIT)
  async back(@Request() req: Req, @Query() query: Record<string, unknown>, @Res() res: FastifyReply) {
    const client = this.google(), trip = this.readTrip(req.cookies[TRIP_COOKIE]);
    res.clearCookie(TRIP_COOKIE, { path: '/' });
    const fail = (why: GoogleProblem) => res.redirect(trip?.link ? `/panel?google=${why}` : `/panel/entrar?${new URLSearchParams({ google: why, ...(trip && trip.to !== '/panel' ? { volver: trip.to } : {}) })}`, 302);
    if (query.error) return fail('cancelado');
    if (!client || !trip || typeof query.code !== 'string' || query.state !== trip.state) return fail('fallo');
    try {
      const account = await arrive(client, query.code, trip);
      if (trip.link) {
        const session = req.cookies[SESSION_COOKIE], user = session ? await this.auth.resolve(session) : undefined;
        if (!user) return fail('fallo');
        await this.auth.linkGoogle(user.id, account);
        return res.redirect('/panel?google=listo', 302);
      }
      const token = await this.auth.loginWithGoogle(account);
      if (!token) return fail('otra');
      this.setCookie(res, token);
      return res.redirect(trip.to, 302);
    } catch (error) { this.log.warn((error as Error).message); return fail('fallo'); }
  }

  private google(): GoogleClient | undefined {
    const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret, WEB_ORIGINS: [web] } = this.config;
    return id && secret && web ? { id, secret, redirect: `${web}/api/auth/google/callback` } : undefined;
  }
  private depart(res: FastifyReply, to: string, link: boolean) {
    const client = this.google();
    if (!client) throw new NotFoundException('Entrar con Google no está activado');
    const { url, trip } = leave(client, to, link);
    // Lax: tiene que volver con el navegador cuando Google lo devuelve aquí
    res.setCookie(TRIP_COOKIE, Buffer.from(JSON.stringify(trip)).toString('base64url'), this.cookie(TRIP_SECONDS));
    return url;
  }
  private readTrip(value: string | undefined) {
    try { return Trip.parse(JSON.parse(Buffer.from(value ?? '', 'base64url').toString())); } catch { return undefined; }
  }
  private cookie(maxAge: number) { return { path: '/', httpOnly: true, sameSite: 'lax', secure: this.config.NODE_ENV === 'production', maxAge } as const; }
  private setCookie(res: FastifyReply, token: string) { res.setCookie(SESSION_COOKIE, token, this.cookie(SESSION_DAYS * 86_400)); }
}
