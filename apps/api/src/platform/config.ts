import { z } from 'zod';

const optional = z.string().optional().transform((v) => v || undefined);
const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  DATABASE_URL: z.string().min(1),
  DATABASE_POOL: z.coerce.number().int().min(1).max(100).default(15),
  REDIS_URL: z.string().min(1),
  WEB_ORIGINS: z.string().default('').transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean)),
  /** IP o rangos CIDR del proxy, separados por coma. Sin esto todos los usuarios compartirían la IP del proxy. */
  TRUSTED_PROXIES: z.string().default('').transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean)),
  /** Dirección interna de la web: con ella y la clave, la API le avisa cuándo rehacer sus páginas. */
  WEB_URL: z.url().optional().or(z.literal('').transform(() => undefined)),
  /** La comparte el servidor web: sus lecturas de páginas no cuentan contra el límite por IP. */
  WEB_SERVER_KEY: z.string().min(24).optional().or(z.literal('').transform(() => undefined)),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(600),
  LOG_LEVEL: z.enum(['silent', 'error', 'warn', 'info', 'debug']).default('info'),
  R2_ENDPOINT: optional, R2_BUCKET: optional, R2_ACCESS_KEY_ID: optional,
  R2_SECRET_ACCESS_KEY: optional, R2_PUBLIC_URL: optional,
  BUNNY_LIBRARY_ID: optional, BUNNY_TOKEN_KEY: optional, BUNNY_CDN_HOST: optional,
});
export type ConfigValues = z.output<typeof Env>;

/** Falla al arrancar, con el nombre de la variable, si la configuración no es válida. */
export function loadConfig(env: NodeJS.ProcessEnv): ConfigValues {
  const parsed = Env.safeParse(env);
  if (!parsed.success) throw new Error(`Configuración inválida:\n${z.prettifyError(parsed.error)}`);
  return parsed.data;
}

export const CONFIG = Symbol('CONFIG');
