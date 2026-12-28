import 'reflect-metadata';
import { readFile } from 'node:fs/promises';
import { loadConfig } from './platform/config.js';
import { PrismaService } from './platform/prisma.service.js';
import { hashCode } from './modules/identity/index.js';

interface SeedCategory { slug: string; name: string; description: string | null; imageUrl: string | null; parentSlug: string | null }
const data = JSON.parse(await readFile(new URL('../prisma/seed-data.json', import.meta.url), 'utf8')) as { categories: SeedCategory[] };
const db = new PrismaService(loadConfig(process.env));

// Solo crea lo que falta: correrlo de nuevo no pisa lo que el dueño editó
await db.category.createMany({
  data: data.categories.map(({ parentSlug: _, ...c }, position) => ({ ...c, position })), skipDuplicates: true,
}).then(async ({ count }) => {
  if (count !== data.categories.length) return;
  const ids = new Map((await db.category.findMany({ select: { id: true, slug: true } })).map((c) => [c.slug, c.id]));
  for (const c of data.categories) if (c.parentSlug) await db.category.update({ where: { slug: c.slug }, data: { parentId: ids.get(c.parentSlug) } });
});

// Solo para probar, con un código conocido. El de verdad lo da `npm run acceso`
if (process.env.SEED_CODE && !(await db.user.count())) await db.user.create({ data: { email: 'dueno', name: 'Administrador', passwordHash: await hashCode(process.env.SEED_CODE.replaceAll('-', '')) } });
console.log(`Listo: ${await db.category.count()} categorías, ${await db.user.count()} cuenta(s) del panel`);
await db.$disconnect();
