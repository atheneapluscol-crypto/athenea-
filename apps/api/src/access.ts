import 'reflect-metadata';
import { giveCode } from './modules/identity/index.js';
import { loadConfig } from './platform/config.js';
import { PrismaService } from './platform/prisma.service.js';

// Para darle al dueño su código la primera vez, o si lo pierde: npm run acceso
const config = loadConfig(process.env), db = new PrismaService(config);
try {
  console.log(`Código de acceso: ${await giveCode(db)}\nSe entra en ${config.PANEL_URL?.origin ?? config.WEB_ORIGINS[0] ?? ''}/panel. No se vuelve a mostrar, y el anterior ya no sirve.`);
} catch (cause) { console.error((cause as Error).message); process.exitCode = 1; } finally { await db.$disconnect(); }
