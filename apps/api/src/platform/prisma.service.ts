import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from '../generated/prisma/client.js';
import { CONFIG, type ConfigValues } from './config.js';

export type Tx = Prisma.TransactionClient;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(@Inject(CONFIG) config: ConfigValues) {
    super({
      adapter: new PrismaPg({
        connectionString: config.DATABASE_URL,
        max: config.DATABASE_POOL,
        // Con la base saturada es mejor fallar pronto que acumular peticiones
        connectionTimeoutMillis: Math.min(3_000, config.DATABASE_TIMEOUT_MS),
        // El segundo corta del lado de la base; el primero, si la base ni siquiera contesta
        query_timeout: config.DATABASE_TIMEOUT_MS, statement_timeout: config.DATABASE_TIMEOUT_MS,
        keepAlive: true,
      }),
    });
  }
  async onModuleDestroy() { await this.$disconnect(); }
}
