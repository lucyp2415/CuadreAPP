import { z } from 'zod';

/** Variables de entorno de la API, validadas al arrancar (sección 8). */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  /**
   * Interfaz donde escucha. `0.0.0.0` (IPv4) basta para el dominio público de Railway; `::`
   * escucha también en IPv6, que necesita la red privada (`api.railway.internal`) en algunos
   * proyectos.
   */
  HOST: z.string().min(1).default('0.0.0.0'),
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'debe ser una URL de PostgreSQL'),
  JWT_SECRET: z.string().min(32, 'debe tener al menos 32 caracteres'),
  JWT_REFRESH_SECRET: z.string().min(32, 'debe tener al menos 32 caracteres'),
  /** Orígenes permitidos para CORS, separados por coma. */
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  /**
   * SameSite de la cookie del refresh token. `lax` sirve cuando web y api comparten sitio
   * (localhost, o app.midominio.com + api.midominio.com). Con dominios distintos hace falta
   * `none`, que obliga a `Secure`.
   */
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  TZ: z.string().default('America/Santo_Domingo'),
  /**
   * Carpeta de las fotos de productos. En Railway es el volumen de la api (`/data/fotos`): sin
   * volumen, los archivos se pierden en cada despliegue.
   */
  FOTOS_DIR: z.string().min(1).default('./fotos'),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(`Variables de entorno inválidas:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
