import type { z } from 'zod';

/**
 * Encadena dos esquemas: `formulario` convierte el texto que escribe la gente (montos, cantidades)
 * y `api` valida el resultado con el esquema compartido de `@cuadre/shared`, el mismo que usa
 * el backend. Equivale a `formulario.pipe(api)`; el cast solo afloja el tipo de entrada de
 * `api`, que en Zod 4 debe coincidir exactamente con la salida de `formulario`.
 */
export function encadenar<F extends z.ZodType, A extends z.ZodType>(formulario: F, api: A) {
  return formulario.pipe(api as unknown as z.ZodType<z.output<A>, z.output<F>>);
}
