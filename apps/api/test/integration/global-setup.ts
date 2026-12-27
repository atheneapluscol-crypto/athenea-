import { execFileSync } from 'node:child_process';
import pg from 'pg';
import { TEST_DB } from './env.js';

export default async function setup() {
  const url = new URL(TEST_DB);
  const name = url.pathname.slice(1);
  // Este archivo borra la base: solo si es inequívocamente de pruebas
  if (!/^[a-z_]+_test$/.test(name)) throw new Error(`"${name}" no parece una base de pruebas`);
  const admin = new pg.Client({ connectionString: Object.assign(new URL(TEST_DB), { pathname: '/postgres' }).href });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.end();
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], { env: { ...process.env, DATABASE_URL: TEST_DB }, stdio: 'pipe' });
}
