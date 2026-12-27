import { AwsClient } from 'aws4fetch';
import { sha256 } from '../../platform/text.js';

/** Enlace de reproducción de Bunny Stream con vencimiento: copiarlo y compartirlo deja de servir. */
export function bunnyEmbedUrl(libraryId: string, tokenKey: string, videoId: string, expiresAt: number): string {
  const token = sha256(`${tokenKey}${videoId}${expiresAt}`);
  return `https://iframe.mediadelivery.net/embed/${libraryId}/${videoId}?token=${token}&expires=${expiresAt}`;
}

export interface R2Config { endpoint: string; bucket: string; accessKeyId: string; secretAccessKey: string }

/** El navegador sube directo a R2. Tipo y tamaño van firmados: no se puede subir otra cosa. */
export async function presignUpload(r2: R2Config, key: string, contentType: string, size: number): Promise<string> {
  const client = new AwsClient({ accessKeyId: r2.accessKeyId, secretAccessKey: r2.secretAccessKey, service: 's3', region: 'auto' });
  const url = new URL(`${r2.endpoint.replace(/\/$/, '')}/${r2.bucket}/${key}`);
  url.searchParams.set('X-Amz-Expires', '300');
  const signed = await client.sign(url, {
    method: 'PUT', headers: { 'content-type': contentType, 'content-length': String(size) }, aws: { signQuery: true, allHeaders: true },
  });
  return signed.url;
}
