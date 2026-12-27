import 'reflect-metadata';
import { readFile } from 'node:fs/promises';
import { SiteSettings } from '@athenea/contracts';
import { loadConfig } from './platform/config.js';
import { PrismaService } from './platform/prisma.service.js';
import { hashPassword } from './modules/identity/index.js';

interface SeedCategory { slug: string; name: string; description: string | null; imageUrl: string | null; parentSlug: string | null }
const data = JSON.parse(await readFile(new URL('../prisma/seed-data.json', import.meta.url), 'utf8')) as { categories: SeedCategory[]; faqs: unknown };
const db = new PrismaService(loadConfig(process.env));

// Solo crea lo que falta: correrlo de nuevo no pisa lo que el dueño editó
await db.category.createMany({
  data: data.categories.map(({ parentSlug: _, ...c }, position) => ({ ...c, position })), skipDuplicates: true,
}).then(async ({ count }) => {
  if (count !== data.categories.length) return;
  const ids = new Map((await db.category.findMany({ select: { id: true, slug: true } })).map((c) => [c.slug, c.id]));
  for (const c of data.categories) if (c.parentSlug) await db.category.update({ where: { slug: c.slug }, data: { parentId: ids.get(c.parentSlug) } });
});
await db.siteSetting.createMany({ data: { key: 'faqs', value: SiteSettings.faqs.parse(data.faqs) }, skipDuplicates: true });

const { SEED_ADMIN_EMAIL: email, SEED_ADMIN_PASSWORD: password } = process.env;
if (email && password) {
  if (password.length < 12) throw new Error('SEED_ADMIN_PASSWORD debe tener al menos 12 caracteres');
  await db.user.createMany({
    data: { email: email.toLowerCase(), name: 'Administrador', phone: '573028219763', role: 'ADMIN', passwordHash: await hashPassword(password), consentAt: new Date(), consentVersion: 'interno' },
    skipDuplicates: true,
  });
}
console.log(`Listo: ${await db.category.count()} categorías, ${await db.user.count({ where: { role: 'ADMIN' } })} administrador(es)`);
await db.$disconnect();
