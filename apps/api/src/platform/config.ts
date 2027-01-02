import { z } from 'zod';

const optional = z.string().optional().transform((v) => v || undefined);
const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  DATABASE_URL: z.string().min(1),
  DATABASE_POOL: z.coerce.number().int().min(1).max(100).default(15),
  REDIS_URL: z.string().min(1),
  WEB_ORIGINS: z.string().default('').transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean)),
  /** Dirección propia del panel. Con ella, sus rutas solo existen en ese dominio. Sin ella (al desarrollar), panel y página comparten el mismo. */
  PANEL_URL: z.url().transform((v) => new URL(v)).optional().or(z.literal('').transform(() => undefined)),
  /** IP o rangos CIDR del proxy, separados por coma. Sin esto todos los usuarios compartirían la IP del proxy. */
  TRUSTED_PROXIES: z.string().default('').transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean)),
  /** Dirección interna de la web, o de cada copia separada por coma: la API les avisa cuándo rehacer sus páginas. */
  WEB_URL: z.string().default('').transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean)).pipe(z.array(z.url({ protocol: /^https?$/ }))),
  /** La comparte el servidor web: sus lecturas de páginas no cuentan contra el límite por IP. */
  WEB_SERVER_KEY: z.string().min(24).optional().or(z.literal('').transform(() => undefined)),
  /** La comparte el bot que mira Dropi: con ella deja su lista y cuenta lo que le respondieron. Sin ella, esas direcciones no existen. */
  BOT_KEY: z.string().min(32).optional().or(z.literal('').transform(() => undefined)),
  /** Dónde contesta ese bot: lo que se le pide desde el panel sale para allá. Sin ella, el panel solo recibe. */
  BOT_URL: z.url({ protocol: /^https?$/ }).transform((v) => new URL(v).origin).optional().or(z.literal('').transform(() => undefined)),
  /** La llave de Claude, para preguntarle al asistente escribiendo. Sin ella, lo que se escribe le llega tal cual al bot. */
  ANTHROPIC_API_KEY: optional,
  /** Cuántas preguntas se le pueden hacer al día entre todos: cada una cuesta. */
  CHAT_PER_DAY: z.coerce.number().int().min(1).default(300),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(600),
  /** Solicitudes atendidas a la vez. A la siguiente se le responde 503 al instante, en vez de dejarlas a todas esperando. */
  MAX_IN_FLIGHT: z.coerce.number().int().min(1).default(2_000),
  LOG_LEVEL: z.enum(['silent', 'error', 'warn', 'info', 'debug']).default('info'),
  /** Canal informativo de WhatsApp mostrado solo a distribuidores registrados dentro del chat. */
  WHATSAPP_CHANNEL_URL: z.url({ protocol: /^https$/ }).optional().or(z.literal('').transform(() => undefined)),
  /** Carpeta donde se guardan las fotos y las guías, y la dirección pública desde la que se ven. */
  MEDIA_DIR: optional, MEDIA_PUBLIC_URL: optional,
  /** Una consulta que tarda más que esto se corta: no puede dejar a los demás esperando. */
  DATABASE_TIMEOUT_MS: z.coerce.number().int().min(100).default(5_000),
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
