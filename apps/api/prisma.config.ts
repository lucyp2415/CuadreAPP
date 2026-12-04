import { defineConfig } from 'prisma/config';

// Prisma 7 no carga `.env` solo. En Railway las variables llegan por el entorno.
try {
  process.loadEnvFile('.env');
} catch {
  // Sin .env local: se usa el entorno.
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // `prisma generate` no necesita conexión; `migrate` falla con un error claro si falta.
    url: process.env.DATABASE_URL ?? '',
  },
});
