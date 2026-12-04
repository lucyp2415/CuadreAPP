import { validateEnv } from './env';

const base = {
  DATABASE_URL: 'postgresql://cuadre:cuadre@localhost:5432/cuadre',
  JWT_SECRET: 'x'.repeat(32),
  JWT_REFRESH_SECRET: 'y'.repeat(32),
};

describe('validateEnv', () => {
  it('aplica los valores por defecto', () => {
    expect(validateEnv(base)).toMatchObject({
      NODE_ENV: 'development',
      PORT: 3000,
      CORS_ORIGIN: 'http://localhost:5173',
      TZ: 'America/Santo_Domingo',
    });
  });

  it('convierte PORT a número', () => {
    expect(validateEnv({ ...base, PORT: '8080' }).PORT).toBe(8080);
  });

  it('explica en español qué variable falta', () => {
    const intento = (): unknown => validateEnv({ ...base, JWT_SECRET: 'corto' });
    expect(intento).toThrow(/Variables de entorno inválidas/);
    expect(intento).toThrow(/JWT_SECRET/);
    expect(intento).toThrow(/al menos 32 caracteres/);
    expect(() => validateEnv({ ...base, DATABASE_URL: 'mysql://x' })).toThrow(/PostgreSQL/);
  });
});
