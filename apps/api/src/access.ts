import 'reflect-metadata';
import { addPerson, giveCode } from './modules/identity/index.js';
import { loadConfig } from './platform/config.js';
import { PrismaService } from './platform/prisma.service.js';

// Los dos códigos que no se piden en el panel. La primera vez crea la cuenta; después, da otro código y el anterior deja de servir.
//   npm run acceso                                  el del dueño
//   npm run acceso -- desarrollador "Su nombre"     el de quien desarrolla
const config = loadConfig(process.env), db = new PrismaService(config), [who, name] = process.argv.slice(2);
try {
  if (who && who !== 'desarrollador') throw new Error('Solo se conoce "desarrollador". Los demás se crean en el panel, en Personas');
  const role = who ? 'DEVELOPER' : 'OWNER', known = await db.user.findFirst({ where: { role }, orderBy: { createdAt: 'asc' } });
  if (known && name) await db.user.update({ where: { id: known.id }, data: { name } });
  const { id } = known ?? await addPerson(db, name ?? (who ? 'Desarrollador' : 'Administrador'), role);
  console.log(`Código de acceso: ${await giveCode(db, id)}\nSe entra en ${config.PANEL_URL?.origin ?? config.WEB_ORIGINS[0] ?? ''}/panel. No se vuelve a mostrar, y el anterior ya no sirve.`);
} catch (cause) { console.error((cause as Error).message); process.exitCode = 1; } finally { await db.$disconnect(); }
