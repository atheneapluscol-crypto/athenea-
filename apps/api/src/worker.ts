import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './app.module.js';

// Una carga de miles de productos sí tarda, y aquí nadie espera
process.env.DATABASE_TIMEOUT_MS ??= '120000';
const app = await NestFactory.createApplicationContext(WorkerModule);
app.enableShutdownHooks();
