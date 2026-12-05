import { z } from 'zod';
import { type MetodoDinero, metodoDineroSchema } from './clientes';
import { textoRequerido } from './comunes';
import { centavosSchema } from './productos';
import { listarVentasSchema } from './ventas';

/** Categorías sugeridas de gasto (la columna es texto libre). */
export const CATEGORIAS_GASTO = [
  'Mercancía',
  'Luz, agua e internet',
  'Alquiler',
  'Sueldos',
  'Transporte',
  'Otro',
] as const;

const categoriaGastoSchema = z
  .string()
  .trim()
  .max(40, 'Usa como máximo 40 caracteres.')
  .transform((valor) => (valor === '' ? null : valor))
  .nullable()
  .optional();

export const crearGastoSchema = z.strictObject(
  {
    monto: centavosSchema('Escribe el monto del gasto.').min(
      1,
      'El monto tiene que ser mayor que cero.',
    ),
    concepto: textoRequerido('Escribe en qué gastaste.', 120),
    categoria: categoriaGastoSchema,
    metodoPago: metodoDineroSchema,
  },
  { error: 'Hay un campo que no se puede usar aquí.' },
);
export type CrearGastoInput = z.input<typeof crearGastoSchema>;
export type CrearGasto = z.output<typeof crearGastoSchema>;

export const actualizarGastoSchema = z.strictObject(
  {
    monto: centavosSchema('Escribe el monto del gasto.')
      .min(1, 'El monto tiene que ser mayor que cero.')
      .optional(),
    concepto: textoRequerido('Escribe en qué gastaste.', 120).optional(),
    categoria: categoriaGastoSchema,
    metodoPago: metodoDineroSchema.optional(),
  },
  { error: 'Hay un campo que no se puede usar aquí.' },
);
export type ActualizarGastoInput = z.input<typeof actualizarGastoSchema>;
export type ActualizarGasto = z.output<typeof actualizarGastoSchema>;

/** Query de `GET /gastos?desde=&hasta=&metodo=`: mismo rango de días que las ventas. */
export const listarGastosSchema = listarVentasSchema;
export type ListarGastos = z.output<typeof listarGastosSchema>;

export interface GastoDatos {
  id: string;
  concepto: string;
  categoria: string | null;
  monto: number;
  metodoPago: MetodoDinero;
  creadoEn: string;
  usuario: { id: string; nombre: string };
}

export interface ListaGastos {
  gastos: GastoDatos[];
  resumen: { cantidad: number; total: number };
}
