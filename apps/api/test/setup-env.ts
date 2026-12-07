/**
 * Variables de entorno para los tests. Carga `apps/api/.env` si existe (desarrollo local)
 * y completa con valores de prueba lo que falte. En CI llegan por el entorno.
 * La base de datos siempre es la de prueba (ver test-db.ts), nunca la de desarrollo.
 */
import { join } from 'node:path';
import { urlBaseDeDatosDePrueba } from './test-db';

try {
  process.loadEnvFile(join(__dirname, '..', '.env'));
} catch {
  // Sin .env: se usan las variables del entorno (CI) y los valores por defecto de abajo.
}

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = urlBaseDeDatosDePrueba(process.env);
process.env.JWT_SECRET ??= 'secreto-de-prueba-para-access-tokens-0123456789';
process.env.JWT_REFRESH_SECRET ??= 'secreto-de-prueba-para-refresh-tokens-0123456789';
process.env.CORS_ORIGIN ??= 'http://localhost:5173';
process.env.COOKIE_SAMESITE ??= 'lax';
// Las fotos de los tests van a una carpeta aparte (ignorada por git), nunca a la de desarrollo.
process.env.FOTOS_DIR = join(__dirname, 'fotos-tmp');
