import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { CODE, startApp, type Harness } from './harness.js';

/**
 * Entrar al panel se limita por IP (10/min), no por cuenta: así, quien prueba códigos a lo loco solo se agota a sí mismo.
 * Detrás de nginx, la IP sale de X-Forwarded-For; por eso la API confía en el proxy. Aquí se prueba que esa cuenta es por IP
 * y no un tope global que cualquiera pueda gastar para cerrarle la puerta al dueño.
 */
let h: Harness;
beforeAll(async () => { h = await startApp(['127.0.0.1']); });
afterAll(async () => { await h.app.close(); });
beforeEach(async () => { await h.reset(); await h.admin(); });

const login = (ip: string, code = 'ZZZZ-ZZZZ-ZZZZ') => h.call('POST', '/auth/login', { headers: { 'x-forwarded-for': ip }, body: { code } });

it('una ráfaga de intentos desde una IP no bloquea a las demás, ni cierra la cuenta', async () => {
  const atacante = '203.0.113.9';
  const rafaga: number[] = [];
  for (let i = 0; i < 13; i++) rafaga.push((await login(atacante)).status);
  // Se agota su propio cupo: primero rechaza por código, luego por exceso
  expect(rafaga.filter((s) => s === 401).length).toBeGreaterThanOrEqual(9);
  expect(rafaga.at(-1)).toBe(429);

  // Otra IP conserva su cupo entero: no es un tope compartido
  expect((await login('198.51.100.7')).status).toBe(401);
  // Y el dueño entra con su código desde su propia IP, pese a la ráfaga del atacante
  expect((await login('198.51.100.7', CODE)).status).toBe(200);
});
