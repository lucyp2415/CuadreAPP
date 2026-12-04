/**
 * Variables de entorno para los tests. Carga `apps/api/.env` si existe (desarrollo local)
 * y completa con valores de prueba lo que falte. En CI llegan por el entorno.
 */
import { join } from 'node:path';

try {
  process.loadEnvFile(join(__dirname, '..', '.env'));
} catch {
  // Sin .env: se usan las variables del entorno (CI) y los valores por defecto de abajo.
}

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL ??= 'postgresql://cuadre:cuadre@localhost:5432/cuadre';
process.env.JWT_SECRET ??= 'secreto-de-prueba-para-access-tokens-0123456789';
process.env.JWT_REFRESH_SECRET ??= 'secreto-de-prueba-para-refresh-tokens-0123456789';
process.env.CORS_ORIGIN ??= 'http://localhost:5173';
