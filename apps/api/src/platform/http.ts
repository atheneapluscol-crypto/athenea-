import {
  BadRequestException, Catch, HttpException, HttpStatus, Logger, SetMetadata,
  createParamDecorator, type ArgumentsHost, type ExceptionFilter, type ExecutionContext, type PipeTransform,
} from '@nestjs/common';
import type { SessionUser } from '@athenea/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

export type Req = FastifyRequest & { user?: SessionUser };

/** public: cualquiera · admin: exige sesión del panel (es lo que aplica si no se indica nada) · owner: además, ser el dueño o quien desarrolla */
export type AccessLevel = 'public' | 'admin' | 'owner';
export const ACCESS = 'access';
export const Access = (level: AccessLevel) => SetMetadata(ACCESS, level);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<Req>().user);

export class ZodPipe<S extends z.ZodType> implements PipeTransform<unknown, z.output<S>> {
  constructor(private readonly schema: S) {}
  transform(value: unknown): z.output<S> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    throw new BadRequestException({
      statusCode: 400, message: 'Datos inválidos',
      issues: result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
}
export const zod = <S extends z.ZodType>(schema: S) => new ZodPipe(schema);
export const uuid = zod(z.uuid());
export const slugParam = zod(z.string().regex(/^[a-z0-9-]{1,200}$/));

export const JSON_TYPE = 'application/json; charset=utf-8';
export const PUBLIC_CACHE = 'public, max-age=30, s-maxage=60, stale-while-revalidate=60';

const PRISMA_ERRORS: Record<string, [number, string]> = {
  P2002: [409, 'Ya existe un registro con ese valor'],
  P2003: [409, 'El registro está en uso o la referencia no existe'],
  P2025: [404, 'No encontrado'],
  P2024: [503, 'Servicio ocupado, intenta de nuevo'],
  P2028: [503, 'Servicio ocupado, intenta de nuevo'],
};

/** Una sola forma de error. Los detalles internos van al log, nunca al cliente. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly log = new Logger('Http');
  catch(error: unknown, host: ArgumentsHost) {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    if (error instanceof HttpException) {
      const body = error.getResponse();
      return reply.status(error.getStatus()).send(typeof body === 'string' ? { statusCode: error.getStatus(), message: body } : body);
    }
    const e = error as { code?: string; statusCode?: number; message?: string };
    const known = e.code ? PRISMA_ERRORS[e.code] : undefined;
    // Que no alcance la base también hay que saberlo
    if (known?.[0] === 503) this.log.error(e.message);
    if (known) return reply.status(known[0]).send({ statusCode: known[0], message: known[1] });
    if (e.statusCode && e.statusCode >= 400 && e.statusCode < 500) {
      return reply.status(e.statusCode).send({ statusCode: e.statusCode, message: e.message });
    }
    this.log.error(error instanceof Error ? error.stack : error);
    return reply.status(HttpStatus.INTERNAL_SERVER_ERROR).send({ statusCode: 500, message: 'Algo falló de nuestro lado. Intenta de nuevo en unos segundos.' });
  }
}
