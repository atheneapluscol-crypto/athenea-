import { ForbiddenException, Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ACCESS, type AccessLevel, type Req } from '../../platform/http.js';
import { AuthService } from './auth.service.js';

export const SESSION_COOKIE = 'athenea_session';

/** Guard global: una ruta sin @Access exige sesión. Olvidar el decorador cierra la ruta, no la abre. */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly auth: AuthService) {}

  async canActivate(ctx: ExecutionContext) {
    const level = this.reflector.getAllAndOverride<AccessLevel | undefined>(ACCESS, [ctx.getHandler(), ctx.getClass()]) ?? 'user';
    if (level === 'public') return true;
    const req = ctx.switchToHttp().getRequest<Req>();
    const token = req.cookies[SESSION_COOKIE];
    req.user = token ? await this.auth.resolve(token) : undefined;
    if (level === 'optional') return true;
    if (!req.user) throw new UnauthorizedException('Inicia sesión para continuar');
    if (level === 'admin' && req.user.role !== 'ADMIN') throw new ForbiddenException('Solo para administradores');
    return true;
  }
}
