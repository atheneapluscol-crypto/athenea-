import { hash, verify } from '@node-rs/argon2';

// Parámetros OWASP para argon2id (19 MiB, 2 pasadas)
const OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };
export const hashPassword = (password: string) => hash(password, OPTIONS);

let dummy: Promise<string> | undefined;
/** Sin usuario se verifica igual contra un hash falso: el tiempo no revela qué correos existen. */
export async function verifyPassword(stored: string | undefined, password: string): Promise<boolean> {
  const target = stored ?? (await (dummy ??= hashPassword('cuenta-inexistente')));
  const ok = await verify(target, password).catch(() => false);
  return stored !== undefined && ok;
}
