import { randomUUID } from 'node:crypto';
import { BadRequestException, Controller, Get, HttpCode, Inject, Injectable, Module, Param, Post, Req, ServiceUnavailableException } from '@nestjs/common';
import { UploadInput, VideoId } from '@athenea/contracts';
import type { FastifyRequest } from 'fastify';
import { CONFIG, type ConfigValues } from '../../platform/config.js';
import { Access, zod } from '../../platform/http.js';
import { createStorage } from '../../platform/storage.js';
import { bunnyEmbedUrl, isYouTube, youTubeEmbedUrl } from './signing.js';

/** Cómo se guarda cada tipo de archivo, y con qué empieza uno de verdad: lo que dice ser no basta. */
const KINDS = {
  'image/jpeg': ['jpg', /^\xff\xd8\xff/], 'image/png': ['png', /^\x89PNG\r\n/], 'image/webp': ['webp', /^RIFF.{4}WEBP/s],
  // Un AVIF lo dice en cualquiera de las marcas con que empieza, no siempre en la primera
  'image/avif': ['avif', /^\0{3}.ftyp(?:.{4}){0,20}?avi[fs]/s], 'application/pdf': ['pdf', /^.{0,1000}%PDF-/s],
} as const;
const PLAYBACK_SECONDS = 4 * 3600;

@Injectable()
export class MediaService {
  private readonly storage;
  constructor(@Inject(CONFIG) private readonly config: ConfigValues) { this.storage = createStorage(config); }

  /** Se guarda en este servidor. Si es una foto, el proceso de tareas la prepara en segundos. */
  async upload(contentType: string, body: Buffer) {
    if (!this.storage) throw new ServiceUnavailableException('Falta configurar dónde se guardan los archivos');
    const input = UploadInput.safeParse({ contentType, size: body.length });
    if (!input.success) throw new BadRequestException('Usa una foto o un PDF de máximo 10 MB');
    const [extension, start] = KINDS[input.data.contentType];
    if (!start.test(body.toString('latin1', 0, 1_024))) throw new BadRequestException('El archivo está dañado, o no es una foto ni un PDF');
    const key = `media/${randomUUID()}.${extension}`;
    await this.storage.put({ key, body });
    return { url: `${this.storage.publicUrl}/${key}` };
  }

  /** Miniatura del video, si el servicio la da. En Bunny hace falta el dominio de su CDN. */
  thumbUrl(videoId: string): string | null {
    if (isYouTube(videoId)) return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
    const host = this.config.BUNNY_CDN_HOST;
    return host ? `https://${host}/${videoId}/thumbnail.jpg` : null;
  }

  playbackUrl(videoId: string): string {
    if (isYouTube(videoId)) return youTubeEmbedUrl(videoId);
    const { BUNNY_LIBRARY_ID: library, BUNNY_TOKEN_KEY: key } = this.config;
    if (!library || !key) throw new ServiceUnavailableException('Falta configurar el servicio de video');
    return bunnyEmbedUrl(library, key, videoId, Math.floor(Date.now() / 1000) + PLAYBACK_SECONDS);
  }
}

@Controller('admin/media') @Access('admin')
class MediaController {
  constructor(private readonly media: MediaService) {}
  @Post('uploads') @HttpCode(200)
  async create(@Req() req: FastifyRequest) {
    const file = req.isMultipart() ? await req.file().catch(() => undefined) : undefined;
    if (!file) throw new BadRequestException('Falta el archivo');
    return this.media.upload(file.mimetype, await file.toBuffer());
  }
  /** Para revisar un video en el panel antes de guardarlo. */
  @Get('videos/:id') video(@Param('id', zod(VideoId)) id: string) { return { url: this.media.playbackUrl(id), thumbUrl: this.media.thumbUrl(id) }; }
}

@Module({ controllers: [MediaController], providers: [MediaService], exports: [MediaService] })
export class MediaModule {}
