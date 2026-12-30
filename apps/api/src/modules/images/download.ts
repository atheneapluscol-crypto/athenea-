import { lookup } from 'node:dns';
import { get as httpGet } from 'node:http';
import { get as httpsGet } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';

const MAX_BYTES = 15 * 1024 * 1024;
const TIMEOUT_MS = 20_000;
const MAX_REDIRECTS = 3;

const PRIVATE = new BlockList();
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]] as const) PRIVATE.addSubnet(net, bits, 'ipv4');
for (const [net, bits] of [['::', 127], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) PRIVATE.addSubnet(net, bits, 'ipv6');
export const isPrivate = (address: string) => { const family = isIP(address); return !family || PRIVATE.check(address, family === 6 ? 'ipv6' : 'ipv4'); };

/** Se revisa la dirección a la que de verdad se conecta, no la que decía el enlace: así no sirve para mirar la red interna. */
const publicLookup: LookupFunction = (host, options, done) => lookup(host, { ...options, all: true }, (error, found) => {
  if (error) return done(error, '', 4);
  const safe = found.filter((a) => !isPrivate(a.address));
  if (!safe.length) return done(new Error('El enlace apunta a una red privada'), '', 4);
  return options.all ? done(null, safe) : done(null, safe[0]!.address, safe[0]!.family);
});

/** Trae una imagen enlazada por el dueño, con tope de peso, de tiempo y de saltos. */
export async function download(source: string, allowPrivate = false, hops = 0): Promise<Buffer> {
  const url = new URL(source);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Solo se aceptan enlaces web');
  const literal = url.hostname.replace(/^\[|\]$/g, '');
  if (!allowPrivate && isIP(literal) && isPrivate(literal)) throw new Error('El enlace apunta a una red privada');
  const next = await new Promise<Buffer | string>((resolve, reject) => {
    const request = (url.protocol === 'https:' ? httpsGet : httpGet)(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: 'image/*', 'user-agent': 'Mozilla/5.0 (compatible; ImageFetcher/1.0)' },
      ...(allowPrivate ? {} : { lookup: publicLookup }),
    }, (res) => {
      const { statusCode = 0, headers } = res;
      if (statusCode >= 300 && statusCode < 400 && headers.location) {
        // Se corta: quien responde sin terminar nunca seguiría gastando red
        res.destroy();
        // Lo que se lanza aquí adentro no lo recibe nadie: tumbaría el proceso
        if (URL.canParse(headers.location, url)) resolve(new URL(headers.location, url).href); else reject(new Error('El enlace lleva a una dirección que no sirve'));
        return;
      }
      if (statusCode !== 200) { res.destroy(); reject(new Error(`El sitio de la imagen respondió ${statusCode}`)); return; }
      const chunks: Buffer[] = []; let size = 0;
      res.on('data', (chunk: Buffer) => { size += chunk.length; if (size > MAX_BYTES) request.destroy(new Error('La imagen pesa más de 15 MB')); else chunks.push(chunk); });
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    });
    request.on('error', reject);
  });
  if (typeof next !== 'string') return next;
  if (hops >= MAX_REDIRECTS) throw new Error('El enlace da demasiadas vueltas');
  return download(next, allowPrivate, hops + 1);
}
