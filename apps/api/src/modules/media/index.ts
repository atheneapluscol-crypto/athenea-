import { randomUUID } from 'node:crypto';
import { Body, Controller, Get, HttpCode, Inject, Injectable, Module, Param, Post, ServiceUnavailableException } from '@nestjs/common';
import { UploadInput, VideoId } from '@athenea/contracts';
import type { z } from 'zod';
import { CONFIG, type ConfigValues } from '../../platform/config.js';
import { Access, zod } from '../../platform/http.js';
import { bunnyEmbedUrl, isYouTube, presignUpload, youTubeEmbedUrl } from './signing.js';

export const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'application/pdf': 'pdf' };
const PLAYBACK_SECONDS = 4 * 3600;

@Injectable()
export class MediaService {
  constructor(@Inject(CONFIG) private readonly config: ConfigValues) {}

  async createUpload({ contentType, size }: z.output<typeof UploadInput>) {
    const { R2_ENDPOINT: endpoint, R2_BUCKET: bucket, R2_ACCESS_KEY_ID: accessKeyId, R2_SECRET_ACCESS_KEY: secretAccessKey, R2_PUBLIC_URL: publicUrl } = this.config;
    if (!endpoint || !bucket || !accessKeyId || !secretAccessKey || !publicUrl) throw new ServiceUnavailableException('Falta configurar el almacenamiento de archivos');
    const key = `media/${randomUUID()}.${EXTENSIONS[contentType]}`;
    return {
      uploadUrl: await presignUpload({ endpoint, bucket, accessKeyId, secretAccessKey }, key, contentType, size),
      publicUrl: `${publicUrl.replace(/\/$/, '')}/${key}`, method: 'PUT', headers: { 'content-type': contentType },
    };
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
  @Post('uploads') @HttpCode(200) create(@Body(zod(UploadInput)) body: z.output<typeof UploadInput>) { return this.media.createUpload(body); }
  /** Para revisar un video en el panel antes de guardarlo. */
  @Get('videos/:id') video(@Param('id', zod(VideoId)) id: string) { return { url: this.media.playbackUrl(id), thumbUrl: this.media.thumbUrl(id) }; }
}

@Module({ controllers: [MediaController], providers: [MediaService], exports: [MediaService] })
export class MediaModule {}
