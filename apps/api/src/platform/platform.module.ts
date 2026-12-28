import { Global, Inject, Module, type OnModuleDestroy } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import type { Redis } from 'ioredis';
import { CacheService, NOTIFY_WEB, REDIS } from './cache.service.js';
import { CONFIG, loadConfig, type ConfigValues } from './config.js';
import { LiveBus } from './live-bus.js';
import { createNotifyWeb } from './notify-web.js';
import { createRedis } from './redis.js';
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
    PrismaService, CacheService, LiveBus,
    { provide: NOTIFY_WEB, inject: [CONFIG], useFactory: (config: ConfigValues) => createNotifyWeb(config.WEB_URL, config.WEB_SERVER_KEY) },
    {
      provide: REDIS, inject: [CONFIG],
      useFactory: (config: ConfigValues) => createRedis(config.REDIS_URL),
    },
  ],
  exports: [PrismaService, CacheService, LiveBus, REDIS],
})
export class PlatformModule implements OnModuleDestroy {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}
  onModuleDestroy() { this.redis.disconnect(); }
}
