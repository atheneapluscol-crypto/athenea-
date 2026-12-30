import 'reflect-metadata';
import { readFile } from 'node:fs/promises';
import { loadConfig } from './platform/config.js';
import { PrismaService } from './platform/prisma.service.js';
import { hashCode } from './modules/identity/index.js';

interface SeedCategory { slug: string; name: string; description: string | null; imageUrl: string | null; parentSlug: string | null }
const data = JSON.parse(await readFile(new URL('../prisma/seed-data.json', import.meta.url), 'utf8')) as { categories: SeedCategory[] };
const db = new PrismaService(loadConfig(process.env));

// Solo crea lo que falta: correrlo de nuevo no pisa lo que el dueño editó
// Todo o nada: si se corta a la mitad, la siguiente vez no sabría cuáles quedaron fuera de su línea
await db.$transaction(async (tx) => {
  const created = new Set((await tx.category.createManyAndReturn({
    data: data.categories.map(({ parentSlug: _, ...c }, position) => ({ ...c, position })), skipDuplicates: true, select: { slug: true },
  })).map((c) => c.slug));
  for (const { slug, parentSlug } of data.categories) if (parentSlug && created.has(slug)) await tx.category.update({ where: { slug }, data: { parent: { connect: { slug: parentSlug } } } });
}, { timeout: 60_000 });

// Solo para probar, con un código conocido. El de verdad lo da `npm run acceso`
if (process.env.SEED_CODE && !(await db.user.count())) await db.user.create({ data: { role: 'OWNER', name: 'Administrador', passwordHash: await hashCode(process.env.SEED_CODE.replaceAll('-', '')) } });
console.log(`Listo: ${await db.category.count()} categorías, ${await db.user.count()} cuenta(s) del panel`);
await db.$disconnect();
