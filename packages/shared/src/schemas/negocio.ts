import { z } from 'zod';
import { textoOpcional, textoRequerido } from './comunes';

/**
 * RNC (9 dígitos) o cédula (11 dígitos). Se aceptan guiones y espacios al escribirlo;
 * se guarda solo con dígitos.
 */
const rncSchema = z
  .string()
  .trim()
  .transform((valor) => valor.replace(/[\s-]/g, ''))
  .refine((valor) => valor === '' || /^(\d{9}|\d{11})$/.test(valor), {
    error: 'El RNC lleva 9 dígitos (o 11 si es una cédula).',
  })
  .transform((valor) => (valor === '' ? null : valor))
  .nullable()
  .optional();

/** Teléfono: dígitos, espacios, guiones, paréntesis y `+`, con 7 a 15 dígitos. */
const telefonoSchema = z
  .string()
  .trim()
  .refine(
    (valor) => {
      if (valor === '') return true;
      const digitos = valor.replace(/\D/g, '').length;
      return /^[\d\s()+-]+$/.test(valor) && digitos >= 7 && digitos <= 15;
    },
    { error: 'Escribe un teléfono válido, por ejemplo 809-555-1234.' },
  )
  .transform((valor) => (valor === '' ? null : valor))
  .nullable()
  .optional();

/**
 * `PATCH /negocio`: todos los campos son opcionales (solo cambia lo que se envía).
 * Un texto vacío borra el dato (queda `null`).
 */
export const actualizarNegocioSchema = z.strictObject(
  {
    nombre: textoRequerido('Escribe el nombre de tu negocio.', 80).optional(),
    rnc: rncSchema,
    telefono: telefonoSchema,
    direccion: textoOpcional(160),
    preciosIncluyenItbis: z.boolean({ error: 'Indica sí o no.' }).optional(),
    permitirVentaSinStock: z.boolean({ error: 'Indica sí o no.' }).optional(),
    diasCambio: z
      .number({ error: 'Escribe cuántos días tiene para cambiar.' })
      .int({ error: 'Escribe los días sin decimales.' })
      .min(0, { error: 'Los días no pueden ser negativos.' })
      .max(365, { error: 'Pon como máximo 365 días.' })
      .optional(),
    usaFiado: z.boolean({ error: 'Indica sí o no.' }).optional(),
  },
  { error: 'Hay un campo que no se puede cambiar aquí.' },
);
export type ActualizarNegocioInput = z.input<typeof actualizarNegocioSchema>;
export type ActualizarNegocio = z.output<typeof actualizarNegocioSchema>;

/** Datos del negocio (aparecen en el ticket). */
export interface NegocioDatos {
  id: string;
  nombre: string;
  rnc: string | null;
  telefono: string | null;
  direccion: string | null;
  preciosIncluyenItbis: boolean;
  permitirVentaSinStock: boolean;
  /** Días para cambiar lo comprado; el ticket dice "Cambios hasta …". 0 = no se muestra. */
  diasCambio: number;
  /** Con `false` el fiado no se usa: no aparece en la app y no se vende fiado. */
  usaFiado: boolean;
}

/** Último día para cambiar lo comprado, o `null` si el negocio no da días de cambio. */
export function fechaLimiteCambio(vendidaEn: Date, diasCambio: number): Date | null {
  if (diasCambio <= 0) return null;
  return new Date(vendidaEn.getTime() + diasCambio * 86_400_000);
}
