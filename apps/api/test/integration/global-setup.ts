import { execFileSync } from 'node:child_process';
import pg from 'pg';
import { TEST_DB, WORKERS } from './env.js';

export default async function setup() {
  // Los Excel se leen en un hilo aparte, que corre el código compilado: que sea el de ahora
  execFileSync('npx', ['swc', 'src', '-d', 'dist', '--strip-leading-paths', '-q']);
  const url = new URL(TEST_DB);
  const name = url.pathname.slice(1);
  // Este archivo borra la base: solo si es inequívocamente de pruebas
  if (!/^[a-z_]+_test$/.test(name)) throw new Error(`"${name}" no parece una base de pruebas`);
  const admin = new pg.Client({ connectionString: Object.assign(new URL(TEST_DB), { pathname: '/postgres' }).href });
  await admin.connect();
  const create = async (db: string, from = 'template1') => {
    await admin.query(`DROP DATABASE IF EXISTS ${db} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${db} TEMPLATE ${from}`);
    // Aquí nada tiene que sobrevivir a un apagón: no se espera al disco en cada guardado
    await admin.query(`ALTER DATABASE ${db} SET synchronous_commit = off`);
    // Como en producción (`deploy/docker-compose.yml`): de esto depende que elija leer por un índice
    await admin.query(`ALTER DATABASE ${db} SET random_page_cost = 1.1`);
    await admin.query(`ALTER DATABASE ${db} SET jit = off`);
  };
  await create(name);
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], { env: { ...process.env, DATABASE_URL: TEST_DB }, stdio: 'pipe' });
  for (let n = 1; n <= WORKERS; n++) await create(`${name}_${n}`, name);
  await admin.end();
}
