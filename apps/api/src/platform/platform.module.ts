import { Global, Inject, Module, type OnModuleDestroy } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { Redis } from 'ioredis';
import { CacheService, NOTIFY_WEB, REDIS } from './cache.service.js';
import { CONFIG, loadConfig, type ConfigValues } from './config.js';
import { createNotifyWeb } from './notify-web.js';
import { PrismaService } from './prisma.service.js';

@Global()
@Module({
  providers: [{ provide: CONFIG, useFactory: () => loadConfig(process.env) }],
  exports: [CONFIG],
})
export class ConfigModule {}

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [CONFIG],
      useFactory: (config: ConfigValues) => {
        const url = new URL(config.REDIS_URL);
        return {
          connection: {
            host: url.hostname, port: Number(url.port || 6379), db: Number(url.pathname.slice(1) || 0),
            username: decodeURIComponent(url.username) || undefined,
            password: decodeURIComponent(url.password) || undefined,
            tls: url.protocol === 'rediss:' ? {} : undefined,
          },
        };
      },
    }),
  ],
  providers: [
    PrismaService, CacheService,
    { provide: NOTIFY_WEB, inject: [CONFIG], useFactory: (config: ConfigValues) => createNotifyWeb(config.WEB_URL, config.WEB_SERVER_KEY) },
    {
      provide: REDIS, inject: [CONFIG],
      useFactory: (config: ConfigValues) => {
        // Falla rápido: la caché nunca debe dejar esperando a un usuario
        const redis = new Redis(config.REDIS_URL, {
          commandTimeout: 500, maxRetriesPerRequest: 1, enableOfflineQueue: false,
          retryStrategy: (n) => Math.min(n * 200, 3000),
        });
        redis.on('error', () => undefined);
        return redis;
      },
    },
  ],
  exports: [PrismaService, CacheService, REDIS],
})
export class PlatformModule implements OnModuleDestroy {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}
  onModuleDestroy() { this.redis.disconnect(); }
}
