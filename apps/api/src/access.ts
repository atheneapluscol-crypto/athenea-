import 'reflect-metadata';
import { PersonInput } from '@athenea/contracts';
import { addPerson, giveCode } from './modules/identity/index.js';
import { loadConfig } from './platform/config.js';
import { PrismaService } from './platform/prisma.service.js';

// Los dos códigos que no se piden en el panel. La primera vez crea la cuenta; después, da otro código y el anterior deja de servir.
//   npm run acceso                                  el del dueño
//   npm run acceso -- desarrollador "Su nombre"     el de quien desarrolla
const config = loadConfig(process.env), db = new PrismaService(config), [who, given] = process.argv.slice(2);
try {
  if (who && who !== 'desarrollador') throw new Error('Solo se conoce "desarrollador". Los demás se crean en el panel, en Personas');
  const name = given === undefined ? undefined : PersonInput.parse({ name: given }).name;
  const role = who ? 'DEVELOPER' : 'OWNER', known = await db.user.findFirst({ where: { role }, orderBy: { createdAt: 'asc' } });
  const code = await db.$transaction(async (tx) => {
    if (known && name) await tx.user.update({ where: { id: known.id }, data: { name } });
    return giveCode(tx, (known ?? await addPerson(tx, name ?? (who ? 'Desarrollador' : 'Administrador'), role)).id);
  });
  console.log(`Código de acceso: ${code}\nSe entra en ${config.PANEL_URL?.origin ?? config.WEB_ORIGINS[0] ?? ''}/panel. No se vuelve a mostrar, y el anterior ya no sirve.`);
} catch (cause) { console.error((cause as Error).message); process.exitCode = 1; } finally { await db.$disconnect(); }
