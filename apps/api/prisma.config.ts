import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // `generate` no necesita conexión; migrate sí.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
