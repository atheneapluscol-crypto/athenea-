import 'reflect-metadata';
import { LoginInput } from '@athenea/contracts';
import { accessLink } from './modules/identity/index.js';
import { loadConfig } from './platform/config.js';
import { PrismaService } from './platform/prisma.service.js';

// Para cuando el dueño olvida la contraseña, o para darle su cuenta la primera vez: npm run acceso -- correo
const email = LoginInput.shape.email.safeParse(process.argv[2]);
if (!email.success) { console.error('Uso: npm run acceso -- correo@ejemplo.com'); process.exit(1); }
const config = loadConfig(process.env), db = new PrismaService(config);
try {
  const token = await accessLink(db, email.data);
  console.log(`Sirve una vez y vence en 24 horas:\n${config.PANEL_URL?.origin ?? config.WEB_ORIGINS[0] ?? ''}/panel/clave#${token}`);
} catch (cause) { console.error((cause as Error).message); process.exitCode = 1; } finally { await db.$disconnect(); }
