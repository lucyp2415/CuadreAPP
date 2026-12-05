import {
  actualizarProductoSchema,
  crearProductoSchema,
  type ProductoDatos,
  toCents,
} from '@cuadre/shared';
import { z } from 'zod';
import { encadenar } from '../../lib/zod';

/**
 * El formulario trabaja con texto (como lo escribe la gente: "1,250.50") y lo convierte a lo que
 * espera la API (centavos enteros) antes de validar con el mismo esquema de `@cuadre/shared`.
 */
function montoTexto(mensajeVacio: string | null) {
  return z
    .string()
    .trim()
    .transform((texto, ctx) => {
      if (texto === '') {
        if (mensajeVacio) ctx.addIssue({ code: 'custom', message: mensajeVacio });
        return null;
      }
      try {
        return toCents(texto);
      } catch {
        ctx.addIssue({ code: 'custom', message: 'Escribe un monto válido, por ejemplo 125.50.' });
        return z.NEVER;
      }
    });
}

const cantidadTexto = z
  .string()
  .trim()
  .transform((texto, ctx) => {
    if (texto === '') return 0;
    if (!/^-?\d+$/.test(texto)) {
      ctx.addIssue({ code: 'custom', message: 'Usa una cantidad entera, sin puntos ni comas.' });
      return z.NEVER;
    }
    return Number(texto);
  });

const camposTexto = {
  nombre: z.string(),
  codigo: z.string(),
  categoriaId: z.string(),
  precio: montoTexto('Escribe el precio.'),
  costo: montoTexto(null),
  itbis: z.enum(['0', '18']).transform(Number),
};

export const productoNuevoFormSchema = encadenar(
  z.object({ ...camposTexto, existencias: cantidadTexto }),
  crearProductoSchema,
);

export const productoEditarFormSchema = encadenar(z.object(camposTexto), actualizarProductoSchema);

export interface ProductoFormValores {
  nombre: string;
  codigo: string;
  categoriaId: string;
  precio: string;
  costo: string;
  itbis: '0' | '18';
  existencias: string;
}

/** Centavos a texto editable sin símbolo ni comas: 125050 → "1250.50". */
export function centsAEditable(cents: number | null): string {
  if (cents === null) return '';
  const pesos = Math.trunc(cents / 100);
  const resto = cents % 100;
  return resto === 0 ? String(pesos) : `${String(pesos)}.${String(resto).padStart(2, '0')}`;
}

export const VALORES_NUEVO: ProductoFormValores = {
  nombre: '',
  codigo: '',
  categoriaId: '',
  precio: '',
  costo: '',
  itbis: '0',
  existencias: '',
};

export function valoresDe(producto: ProductoDatos): ProductoFormValores {
  return {
    nombre: producto.nombre,
    codigo: producto.codigo ?? '',
    categoriaId: producto.categoria?.id ?? '',
    precio: centsAEditable(producto.precio),
    costo: centsAEditable(producto.costo),
    itbis: producto.itbis === 18 ? '18' : '0',
    existencias: String(producto.existencias),
  };
}
