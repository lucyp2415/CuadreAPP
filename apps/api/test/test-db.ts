/**
 * Los e2e usan su propia base de datos para no ensuciar la de desarrollo:
 * `TEST_DATABASE_URL` si existe; si no, la de `DATABASE_URL` con el sufijo `_test`
 * (`cuadre` → `cuadre_test`). Si el nombre ya termina en `_test` se usa tal cual (CI).
 */
export function urlBaseDeDatosDePrueba(env: NodeJS.ProcessEnv): string {
  if (env.TEST_DATABASE_URL) return env.TEST_DATABASE_URL;
  const url = new URL(env.DATABASE_URL ?? 'postgresql://cuadre:cuadre@localhost:5432/cuadre');
  const nombre = url.pathname.replace(/^\//, '') || 'cuadre';
  if (!nombre.endsWith('_test')) url.pathname = `/${nombre}_test`;
  return url.toString();
}
