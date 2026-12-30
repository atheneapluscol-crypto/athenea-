import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { imageWidths } from '@athenea/contracts';

// Cada imagen usa un solo hilo: el proceso de tareas comparte máquina con quien atiende visitas
sharp.concurrency(1);
sharp.cache(false);
const MAX_PIXELS = 50_000_000;
const EXTENSIONS: Record<string, string> = { jpeg: 'jpg', png: 'png', webp: 'webp', heif: 'avif', gif: 'gif', svg: 'svg' };

export interface PreparedFile { key: string; body: Buffer }
/** `main` es la dirección que se guarda: de ella salen todas las demás. */
export interface PreparedImage { key: string; main: string; files: PreparedFile[] }

/**
 * Todos los tamaños de una imagen. La dirección lo dice todo: huella, medidas y color de fondo
 * (`img/<huella>-<ancho>x<alto>-<color>/<ancho>.webp` o `.avif`), así la web sabe qué pedir sin consultar nada más.
 * La huella sale del contenido: el archivo nunca cambia y se puede guardar para siempre.
 */
export async function prepareImage(original: Buffer): Promise<PreparedImage> {
  const open = () => sharp(original, { limitInputPixels: MAX_PIXELS, failOn: 'truncated' }).rotate();
  const { format, width: w = 0, height: h = 0, orientation = 1 } = await sharp(original, { limitInputPixels: MAX_PIXELS }).metadata();
  const extension = EXTENSIONS[format ?? ''];
  if (!extension || !w || !h) throw new Error('No es una imagen que se pueda mostrar');
  const [width, height] = orientation >= 5 ? [h, w] : [w, h];
  // `stats` mira la imagen de entrada, no lo que se le pidió hacer: primero se deja hecha la pequeña
  const { dominant } = await sharp(await open().resize(64, 64, { fit: 'inside' }).flatten({ background: '#fff' }).toColourspace('srgb').png().toBuffer()).stats();
  const color = [dominant.r, dominant.g, dominant.b].map((c) => c.toString(16).padStart(2, '0')).join('');
  const hash = createHash('sha256').update(original).digest('hex').slice(0, 16);
  const key = `img/${hash}-${width}x${height}-${color}`;
  // Un SVG puede traer código, y desde nuestra dirección correría como nuestro: de él solo quedan las copias en foto
  const files: PreparedFile[] = extension === 'svg' ? [] : [{ key: `${key}/original.${extension}`, body: original }];
  // Para la vista previa de un enlace: WhatsApp no siempre muestra las WebP
  files.push({ key: `${key}/compartir.jpg`, body: await open().resize({ width: 1200, withoutEnlargement: true }).flatten({ background: '#fff' }).jpeg({ quality: 80, mozjpeg: true }).toBuffer() });
  // La foto en 150 bytes: viaja dentro de la página y se ve borrosa mientras llega la buena
  files.push({ key: `${key}/mini.webp`, body: await open().resize({ width: 16 }).webp({ quality: 40, effort: 6 }).toBuffer() });
  const widths = imageWidths(width);
  // AVIF pesa cerca de un tercio menos que WebP y se ve igual; WebP queda para los navegadores que no la entienden
  for (const size of widths) {
    const sized = open().resize({ width: size });
    files.push({ key: `${key}/${size}.avif`, body: await sized.clone().avif({ quality: 58, effort: 3 }).toBuffer() }, { key: `${key}/${size}.webp`, body: await sized.webp({ quality: 78, effort: 5, smartSubsample: true }).toBuffer() });
  }
  return { key, main: `${key}/${widths.at(-1)}.webp`, files };
}
