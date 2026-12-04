import { z } from 'zod';

/** Texto obligatorio: se recorta y no puede quedar vacío. */
export function textoRequerido(mensajeVacio: string, max: number) {
  return z
    .string({ error: mensajeVacio })
    .trim()
    .min(1, mensajeVacio)
    .max(max, `Usa como máximo ${String(max)} caracteres.`);
}

/**
 * Texto opcional que se puede borrar: `''` (campo vaciado en un formulario) se guarda como `null`.
 * `undefined` significa "no cambiar" en un PATCH.
 */
export function textoOpcional(max: number) {
  return z
    .string()
    .trim()
    .max(max, `Usa como máximo ${String(max)} caracteres.`)
    .transform((valor) => (valor === '' ? null : valor))
    .nullable()
    .optional();
}

/** Correo: se recorta y se pasa a minúsculas antes de validarlo. */
export const emailSchema = z
  .string({ error: 'Escribe tu correo.' })
  .trim()
  .toLowerCase()
  .min(1, 'Escribe tu correo.')
  .max(254, 'Ese correo es demasiado largo.')
  .pipe(z.email('Ese correo no parece válido. Revisa que tenga @ y un dominio.'));
