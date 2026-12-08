import { z } from 'zod';
import { type EstadoVenta, MetodoPago } from '../enums';
import { textoOpcional, textoRequerido } from './comunes';
import { centavosSchema } from './productos';

const RD = /^8[024]9\d{7}$/;
const INTERNACIONAL = /^\+[1-9]\d{7,14}$/;
export const MENSAJE_TELEFONO =
  'Escribe un teléfono de RD (809, 829 u 849) o uno extranjero con + y el código del país.';

/**
 * Teléfono: los de RD se guardan con sus 10 dígitos (`8095550123`); los extranjeros, con `+`
 * y el código del país (`+34612345678`, formato E.164). Acepta guiones, espacios, paréntesis,
 * puntos y el prefijo `00` en lugar de `+`.
 */
export function normalizarTelefono(valor: string): string | null {
  const limpio = valor.replace(/[\s\-().]/g, '').replace(/^00/, '+');
  if (limpio === '') return '';
  const sinUno = limpio.replace(/^\+?1(?=\d{10}$)/, '');
  if (RD.test(sinUno)) return sinUno;
  if (INTERNACIONAL.test(limpio)) return limpio;
  return null;
}

export const telefonoSchema = z
  .string()
  .trim()
  .transform((valor, ctx) => {
    const normal = normalizarTelefono(valor);
    if (normal === null) {
      ctx.addIssue({ code: 'custom', message: MENSAJE_TELEFONO });
      return z.NEVER;
    }
    return normal === '' ? null : normal;
  })
  .nullable()
  .optional();

/** `8095550123` → `809-555-0123`; los extranjeros se muestran tal cual (`+34612345678`). */
export function formatTelefono(telefono: string): string {
  return telefono.replace(/^(\d{3})(\d{3})(\d{4})$/, '$1-$2-$3');
}

/** Enlace de WhatsApp con un mensaje prellenado (RD lleva el código de país 1). */
export function enlaceWhatsAppA(telefono: string, mensaje: string): string {
  const numero = telefono.startsWith('+') ? telefono.slice(1) : `1${telefono}`;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}

/** Correo opcional (para promociones): vacío se guarda como `null`. */
export const emailOpcionalSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Ese correo es demasiado largo.')
  .transform((valor) => (valor === '' ? null : valor))
  .pipe(z.email('Ese correo no parece válido. Revisa que tenga @ y un dominio.').nullable())
  .nullable()
  .optional();

const DIAS_POR_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const;

/** Cumpleaños sin año, como `"MM-DD"` (`"03-14"`). Vacío se guarda como `null`. */
export const cumpleanosSchema = z
  .string()
  .trim()
  .refine(
    (valor) => {
      if (valor === '') return true;
      const partes = /^(\d{2})-(\d{2})$/.exec(valor);
      if (!partes) return false;
      const mes = Number(partes[1]);
      const dia = Number(partes[2]);
      return mes >= 1 && mes <= 12 && dia >= 1 && dia <= (DIAS_POR_MES[mes - 1] ?? 0);
    },
    { error: 'Elige el día y el mes del cumpleaños.' },
  )
  .transform((valor) => (valor === '' ? null : valor))
  .nullable()
  .optional();

/** `"03-14"` → `"14 de marzo"`. */
export function formatCumpleanos(cumpleanos: string): string {
  const [mes, dia] = cumpleanos.split('-').map(Number);
  return `${String(dia)} de ${MESES[(mes ?? 1) - 1] ?? ''}`;
}

/** Nombre para mostrar: nombre y apellido (si lo tiene). */
export function nombreCliente(cliente: { nombre: string; apellido?: string | null }): string {
  return cliente.apellido ? `${cliente.nombre} ${cliente.apellido}` : cliente.nombre;
}

/** Ficha del cliente: solo el nombre es obligatorio (así se crea rápido al fiar o vender). */
export const crearClienteSchema = z.strictObject(
  {
    nombre: textoRequerido('Escribe el nombre del cliente.', 80),
    apellido: textoOpcional(80),
    telefono: telefonoSchema,
    email: emailOpcionalSchema,
    direccion: textoOpcional(200),
    nota: textoOpcional(200),
    cumpleanos: cumpleanosSchema,
  },
  { error: 'Hay un campo que no se puede usar aquí.' },
);
export type CrearClienteInput = z.input<typeof crearClienteSchema>;
export type CrearCliente = z.output<typeof crearClienteSchema>;

export const actualizarClienteSchema = z.strictObject(
  {
    nombre: textoRequerido('Escribe el nombre del cliente.', 80).optional(),
    apellido: textoOpcional(80),
    telefono: telefonoSchema,
    email: emailOpcionalSchema,
    direccion: textoOpcional(200),
    nota: textoOpcional(200),
    cumpleanos: cumpleanosSchema,
    /** `false` desactiva al cliente (no se borra); `true` lo activa de nuevo. */
    activo: z.boolean().optional(),
  },
  { error: 'Hay un campo que no se puede usar aquí.' },
);
export type ActualizarClienteInput = z.input<typeof actualizarClienteSchema>;
export type ActualizarCliente = z.output<typeof actualizarClienteSchema>;

/** Query de `GET /clientes?buscar=&deudores=&inactivos=`. `inactivos=true` lista solo los desactivados. */
export const listarClientesSchema = z.object({
  buscar: z.string().trim().max(80).optional(),
  deudores: z
    .enum(['true', 'false'], { error: 'deudores es true o false.' })
    .transform((valor) => valor === 'true')
    .optional(),
  inactivos: z
    .enum(['true', 'false'], { error: 'inactivos es true o false.' })
    .transform((valor) => valor === 'true')
    .optional(),
});
export type ListarClientes = z.output<typeof listarClientesSchema>;

/** Métodos con los que se puede pagar un abono o un gasto (nunca fiado). */
export const METODOS_DINERO = [
  MetodoPago.EFECTIVO,
  MetodoPago.TARJETA,
  MetodoPago.TRANSFERENCIA,
] as const;
export type MetodoDinero = (typeof METODOS_DINERO)[number];

export const metodoDineroSchema = z.enum(METODOS_DINERO, {
  error: 'Elige efectivo, tarjeta o transferencia.',
});

/** `POST /fiado/abonos`. */
export const crearAbonoSchema = z.strictObject(
  {
    clienteId: z.string({ error: 'Elige el cliente.' }).trim().min(1, 'Elige el cliente.').max(40),
    monto: centavosSchema('Escribe el monto del abono.').min(
      1,
      'El abono tiene que ser mayor que cero.',
    ),
    metodoPago: metodoDineroSchema,
  },
  { error: 'Hay un campo que no se puede usar aquí.' },
);
export type CrearAbonoInput = z.input<typeof crearAbonoSchema>;
export type CrearAbono = z.output<typeof crearAbonoSchema>;

// ── Respuestas ────────────────────────────────────────────────────────────────

export interface ClienteDatos {
  id: string;
  nombre: string;
  apellido: string | null;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  nota: string | null;
  /** Cumpleaños `"MM-DD"` (sin año) o `null`. */
  cumpleanos: string | null;
  /** Desactivado: no aparece para fiarle, pero conserva su historial y su saldo. */
  activo: boolean;
  /** Fiados − abonos, en centavos (derivado). Negativo = saldo a favor del cliente. */
  saldo: number;
}

export interface AbonoDatos {
  id: string;
  clienteId: string;
  monto: number;
  metodoPago: MetodoDinero;
  creadoEn: string;
}

/** `POST /fiado/abonos/:id/anular` (solo el dueño). */
export const anularAbonoSchema = z.strictObject(
  { motivo: textoRequerido('Escribe por qué anulas el abono.', 160) },
  { error: 'Hay un campo que no se puede usar aquí.' },
);
export type AnularAbonoInput = z.input<typeof anularAbonoSchema>;
export type AnularAbono = z.output<typeof anularAbonoSchema>;

/** Abono recién registrado (o anulado), con el saldo que le queda al cliente. */
export interface AbonoRespuesta {
  abono: AbonoDatos;
  saldo: number;
}

/** Una línea del estado de cuenta, de la más vieja a la más nueva. */
export type MovimientoCuenta =
  | {
      tipo: 'FIADO';
      id: string;
      fecha: string;
      numero: number;
      monto: number;
      estado: EstadoVenta;
      /** Saldo después de este movimiento (las anuladas no lo cambian). */
      saldo: number;
    }
  | {
      tipo: 'ABONO';
      id: string;
      fecha: string;
      monto: number;
      metodoPago: MetodoDinero;
      /** Anulado por el dueño: se muestra, pero no baja el saldo. */
      anulado: boolean;
      motivoAnulacion: string | null;
      saldo: number;
    };

export interface EstadoCuenta {
  cliente: ClienteDatos;
  /** Suma de ventas fiadas no anuladas. */
  fiado: number;
  abonado: number;
  saldo: number;
  movimientos: MovimientoCuenta[];
}

export interface ListaDeudores {
  deudores: ClienteDatos[];
  /** Suma de los saldos pendientes. */
  total: number;
}

/** Mensaje de recordatorio de fiado para WhatsApp. */
export function mensajeRecordatorio(cliente: string, negocio: string, saldoTexto: string): string {
  return (
    `Hola, ${cliente}. Te saluda ${negocio}. ` +
    `Te recordamos que tienes un balance pendiente de ${saldoTexto}. ` +
    '¡Gracias por tu preferencia!'
  );
}
