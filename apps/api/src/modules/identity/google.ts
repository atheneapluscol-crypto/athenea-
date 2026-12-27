import { createHash } from 'node:crypto';
import { z } from 'zod';
import { newToken } from './access-link.js';

/** Lo que se necesita al volver de Google. Va en una cookie del mismo navegador que salió: un enlace de regreso ajeno no sirve. */
export const Trip = z.object({ state: z.string(), nonce: z.string(), verifier: z.string(), to: z.string(), link: z.boolean() });
export type Trip = z.output<typeof Trip>;
export interface GoogleClient { id: string; secret: string; redirect: string }
export interface GoogleAccount { id: string; email: string; /** Google responde por ese correo: es de Gmail o de una empresa en Google. */ sure: boolean }

const Claims = z.object({
  iss: z.enum(['https://accounts.google.com', 'accounts.google.com']), aud: z.string(), exp: z.number(), nonce: z.string(),
  sub: z.string().min(1), email: z.string().transform((v) => v.toLowerCase()), email_verified: z.literal(true), hd: z.string().optional(),
});

export function leave(client: GoogleClient, to: string, link: boolean): { url: string; trip: Trip } {
  const trip = { state: newToken(), nonce: newToken(), verifier: newToken(), to, link };
  const url = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: client.id, redirect_uri: client.redirect, response_type: 'code', scope: 'openid email', prompt: 'select_account', state: trip.state, nonce: trip.nonce,
    code_challenge: createHash('sha256').update(trip.verifier).digest('base64url'), code_challenge_method: 'S256',
  })}`;
  return { url, trip };
}

/** Cambia el código por la cuenta. La respuesta llega directo de Google por HTTPS: por eso no hace falta verificar la firma, pero sí que sea para esta página y este intento. */
export async function arrive(client: GoogleClient, code: string, trip: Trip): Promise<GoogleAccount> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', signal: AbortSignal.timeout(8_000),
    body: new URLSearchParams({ code, client_id: client.id, client_secret: client.secret, redirect_uri: client.redirect, grant_type: 'authorization_code', code_verifier: trip.verifier }),
  });
  if (!res.ok) throw new Error(`Google respondió ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const { id_token } = z.object({ id_token: z.string() }).parse(await res.json());
  const claims = Claims.parse(JSON.parse(Buffer.from(id_token.split('.')[1] ?? '', 'base64url').toString()));
  if (claims.aud !== client.id || claims.nonce !== trip.nonce || claims.exp * 1000 < Date.now()) throw new Error('La respuesta de Google no es de este intento');
  return { id: claims.sub, email: claims.email, sure: claims.email.endsWith('@gmail.com') || Boolean(claims.hd) };
}
