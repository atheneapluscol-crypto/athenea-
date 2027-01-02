import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import type { SupportAttachment } from '@athenea/contracts';

export const SUPPORT_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
const PRIVATE_DIR_NAME = '.support-private';

type KindRule = { kind: 'image' | 'audio'; ext: string; mime: string; match: (head: Buffer) => boolean };

const hasAscii = (head: Buffer, offset: number, text: string) =>
  head.length >= offset + text.length && head.toString('ascii', offset, offset + text.length) === text;

const RULES: readonly KindRule[] = [
  { kind: 'image', ext: 'jpg', mime: 'image/jpeg', match: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { kind: 'image', ext: 'png', mime: 'image/png', match: (b) => b.length >= 8 && b[0] === 0x89 && hasAscii(b, 1, 'PNG\r\n') },
  { kind: 'image', ext: 'webp', mime: 'image/webp', match: (b) => hasAscii(b, 0, 'RIFF') && hasAscii(b, 8, 'WEBP') },
  { kind: 'audio', ext: 'webm', mime: 'audio/webm', match: (b) => b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 },
  { kind: 'audio', ext: 'ogg', mime: 'audio/ogg', match: (b) => hasAscii(b, 0, 'OggS') },
  { kind: 'audio', ext: 'wav', mime: 'audio/wav', match: (b) => hasAscii(b, 0, 'RIFF') && hasAscii(b, 8, 'WAVE') },
  { kind: 'audio', ext: 'm4a', mime: 'audio/mp4', match: (b) => hasAscii(b, 4, 'ftyp') },
  {
    kind: 'audio',
    ext: 'mp3',
    mime: 'audio/mpeg',
    match: (b) => hasAscii(b, 0, 'ID3') || (b.length >= 2 && b[0] === 0xff && (b[1]! & 0xe0) === 0xe0),
  },
];

const MIME_BY_EXT: Record<string, string> = Object.fromEntries(RULES.map((r) => [r.ext, r.mime]));

/** `<threadUuid>_<attachmentUuid>.<ext>` evita traversal y permite validar dueño antes de leer disco. */
export const SUPPORT_FILE_RE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(jpg|png|webp|webm|ogg|wav|m4a|mp3)$/;

function privateRoot(mediaDir: string | undefined): string {
  if (!mediaDir) throw new ServiceUnavailableException('Falta configurar dónde se guardan los archivos');
  return resolve(mediaDir, PRIVATE_DIR_NAME);
}

function safeName(original: string, fallbackExt: string): string {
  const cleaned = original.replace(/[^\p{L}\p{N}._\- ]+/gu, '').trim().slice(0, 80);
  return cleaned || `adjunto.${fallbackExt}`;
}

export async function saveSupportAttachment(
  mediaDir: string | undefined,
  threadId: string,
  file: { filename: string; mimetype: string; body: Buffer },
): Promise<SupportAttachment> {
  if (!file.body.length) throw new BadRequestException('El archivo está vacío');
  if (file.body.length > SUPPORT_UPLOAD_MAX_BYTES) {
    throw new BadRequestException('El archivo supera el máximo permitido (5 MB)');
  }

  const head = file.body.subarray(0, 64);
  const declared = file.mimetype.split(';')[0]!.trim().toLowerCase();
  const matched = RULES.find((r) => r.match(head) && (declared === r.mime || !declared || declared === 'application/octet-stream' || (declared.startsWith('audio/') && r.kind === 'audio') || (declared.startsWith('image/') && r.kind === 'image')));
  if (!matched) {
    throw new BadRequestException('Solo se permiten imágenes (JPG, PNG, WebP) o audios (WebM, OGG, MP3, M4A, WAV)');
  }

  const root = privateRoot(mediaDir);
  const id = randomUUID();
  const storedName = `${threadId}_${id}.${matched.ext}`;
  const target = join(root, storedName);
  const draft = `${target}.${randomUUID()}.tmp`;
  await mkdir(root, { recursive: true });
  try {
    await writeFile(draft, file.body);
    await rename(draft, target);
  } catch (error) {
    await rm(draft, { force: true }).catch(() => undefined);
    throw error;
  }

  return {
    id,
    kind: matched.kind,
    name: safeName(file.filename, matched.ext),
    mime: matched.mime,
    size: file.body.length,
    url: `/api/support/attachments/${storedName}`,
  };
}

export async function readSupportAttachmentFile(mediaDir: string | undefined, fileName: string): Promise<{ body: Buffer; mime: string } | null> {
  const match = SUPPORT_FILE_RE.exec(fileName);
  if (!match) return null;
  const root = privateRoot(mediaDir);
  const target = resolve(root, fileName);
  if (!target.startsWith(root + sep)) return null;
  const body = await readFile(target).catch(() => null);
  if (!body) return null;
  return { body, mime: MIME_BY_EXT[match[3]!] ?? 'application/octet-stream' };
}
