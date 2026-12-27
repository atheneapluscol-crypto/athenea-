import { Redis } from 'ioredis';

const TIMEOUT_MS = 400;
/** Tantas esperas agotadas seguidas, sin una sola respuesta en medio, y se deja de insistir. */
const GIVE_UP_AFTER = 5;

/**
 * Falla rápido: la caché nunca debe dejar esperando a un usuario. Un Redis caído rechaza de una vez; el peligroso es el
 * que acepta y no contesta, porque cada visita gastaría la espera completa. Tras varias seguidas se corta la conexión, y
 * mientras no vuelva a responder todo sigue sin él, al instante.
 */
export function createRedis(url: string): Redis {
  const redis = new Redis(url, {
    commandTimeout: TIMEOUT_MS, connectTimeout: 2_000, maxRetriesPerRequest: 1, enableOfflineQueue: false,
    // Lo que quedó sin respuesta ya se dio por fallido. Reenviarlo al volver contaría otra vez como silencio, y se cortaría sin fin
    autoResendUnfulfilledCommands: false,
    retryStrategy: (n) => Math.min(n * 200, 3_000),
  });
  let silent = 0;
  const send = redis.sendCommand.bind(redis);
  redis.sendCommand = (command, stream) => {
    const result = send(command, stream);
    command.promise.then(() => { silent = 0; }, (error: Error) => {
      if (error.message !== 'Command timed out' || ++silent < GIVE_UP_AFTER) return;
      silent = 0;
      if (redis.status === 'ready') redis.disconnect(true);
    });
    return result;
  };
  redis.on('error', () => undefined);
  return redis;
}
