import type { Config } from 'jest';

/** Tests e2e: levantan la app completa y usan la base de datos de `DATABASE_URL`. */
const config: Config = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '..',
  roots: ['<rootDir>/test'],
  testRegex: '.*\\.e2e-spec\\.ts$',
  transform: { '^.+\\.(t|j)s$': 'ts-jest' },
  // El cliente generado de Prisma importa `./x.js` apuntando a archivos `.ts`.
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  setupFiles: ['<rootDir>/test/setup-env.ts'],
  testEnvironment: 'node',
  testTimeout: 20000,
};

export default config;
