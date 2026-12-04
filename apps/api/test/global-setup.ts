/**
 * Antes de los e2e: crea la base de datos de prueba si no existe y le aplica las migraciones.
 */
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { Client } from 'pg';
import { urlBaseDeDatosDePrueba } from './test-db';

export default async function globalSetup(): Promise<void> {
  try {
    process.loadEnvFile(join(__dirname, '..', '.env'));
  } catch {
    // Sin .env (CI): las variables llegan por el entorno.
  }
  const url = urlBaseDeDatosDePrueba(process.env);
  const nombre = new URL(url).pathname.slice(1);

  const admin = new URL(url);
  admin.pathname = '/postgres';
  const cliente = new Client({ connectionString: admin.toString() });
  await cliente.connect();
  try {
    const { rowCount } = await cliente.query('SELECT 1 FROM pg_database WHERE datname = $1', [
      nombre,
    ]);
    if (!rowCount) await cliente.query(`CREATE DATABASE "${nombre.replace(/"/g, '""')}"`);
  } finally {
    await cliente.end();
  }

  execSync('pnpm exec prisma migrate deploy', {
    cwd: join(__dirname, '..'),
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });
}
