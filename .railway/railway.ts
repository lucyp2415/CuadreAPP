// Infraestructura de Cuadre en Railway (sección 8 de la especificación). Reemplaza a los
// `railway.json` por servicio, que Railway ya no acepta en proyectos nuevos.
//
//   railway config plan    → muestra qué cambiaría
//   railway config apply   → lo aplica
//
// Las variables (secretos, DATABASE_URL, CORS_ORIGIN…) NO van aquí: se manejan en Railway
// (`variables.managed: false`). La lista está en docs/despliegue.md.
import { defineRailway, github, postgres, project, service, volume } from 'railway/iac';

const REPO = 'lucyp2415/CuadreAPP';

export default defineRailway(() => {
  const Postgres = postgres('Postgres', {
    region: 'iad',
    volume: { allowOnlineResize: true, region: 'iad', sizeMB: 500 },
  });
  Postgres.deploy = { multiRegionConfig: { iad: { numReplicas: 1 } } };
  Postgres.networking = { privateNetworkEndpoint: 'postgres' };
  const postgresVolume = volume('postgres-volume', {
    alerts: { usage: { '100': {}, '80': {}, '95': {} } },
    allowOnlineResize: true,
    region: 'iad',
    sizeMB: 500,
  });

  // Fotos de productos (FOTOS_DIR=/data/fotos en la api). Sin volumen se borrarían al desplegar.
  const fotosVolume = volume('api-fotos', {
    alerts: { usage: { '100': {}, '80': {}, '95': {} } },
    allowOnlineResize: true,
    region: 'iad',
    sizeMB: 1000,
  });

  // `--prod=false`: con NODE_ENV=production pnpm omitiría las devDependencies (Nest CLI, Prisma).
  const instalar = 'pnpm install --frozen-lockfile --prod=false';

  const api = service('api', {
    source: github(REPO, { branch: 'main' }),
    build: {
      buildEnvironment: 'V3',
      builder: 'RAILPACK',
      buildCommand: `${instalar} && pnpm --filter @cuadre/shared build && pnpm --filter @cuadre/api exec prisma generate && pnpm --filter @cuadre/api build`,
      watchPatterns: ['apps/api/**', 'packages/shared/**', 'pnpm-lock.yaml'],
    },
    deploy: {
      // Migraciones y luego el seed de demo (no hace nada sin SEED_DEMO=true o si ya existe).
      preDeployCommand: [
        'pnpm --filter @cuadre/api exec prisma migrate deploy && pnpm --filter @cuadre/api seed:demo',
      ],
      startCommand: 'pnpm --filter @cuadre/api start:prod',
      healthcheckPath: '/api/health',
      healthcheckTimeout: 120,
      restartPolicyType: 'ON_FAILURE',
      restartPolicyMaxRetries: 5,
    },
    replicas: { iad: 1 },
    volumeMounts: { '/data': fotosVolume },
  });

  const web = service('web', {
    source: github(REPO, { branch: 'main' }),
    build: {
      buildEnvironment: 'V3',
      builder: 'RAILPACK',
      buildCommand: `${instalar} && pnpm --filter @cuadre/shared build && pnpm --filter @cuadre/web build`,
      watchPatterns: ['apps/web/**', 'packages/shared/**', 'pnpm-lock.yaml'],
    },
    deploy: {
      // Sirve dist y pasa /api a la api por la red privada (apps/web/server.mjs).
      startCommand: 'pnpm --filter @cuadre/web start',
      healthcheckPath: '/',
      healthcheckTimeout: 60,
      restartPolicyType: 'ON_FAILURE',
      restartPolicyMaxRetries: 5,
    },
    replicas: { iad: 1 },
  });

  return project('cuadre', {
    variables: { managed: false },
    resources: [web, api, Postgres, postgresVolume, fotosVolume],
  });
});
