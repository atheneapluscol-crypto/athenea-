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
        // Las conexiones no se cierran por falta de uso: abrir otra le costaría 25 ms a la primera visita después de un rato quieto
        keepAlive: true, idleTimeoutMillis: 0,
      }),
      // Guardar aguanta un pico: por defecto se rendía a los 2 s de esperar conexión, antes que una simple lectura
      transactionOptions: { maxWait: 5_000, timeout: 2 * config.DATABASE_TIMEOUT_MS },
    });
  }
  async onModuleDestroy() { await this.$disconnect(); }
}
