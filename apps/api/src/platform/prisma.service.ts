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
        connectionTimeoutMillis: 5_000,
      }),
    });
  }
  async onModuleDestroy() { await this.$disconnect(); }
}
