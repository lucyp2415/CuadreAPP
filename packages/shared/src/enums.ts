/** Enums del dominio (espejo de los enums de Prisma, sección 4 de la especificación). */

export const Rol = { DUENO: 'DUENO', CAJERO: 'CAJERO' } as const;
export type Rol = (typeof Rol)[keyof typeof Rol];

export const MetodoPago = {
  EFECTIVO: 'EFECTIVO',
  TARJETA: 'TARJETA',
  TRANSFERENCIA: 'TRANSFERENCIA',
  FIADO: 'FIADO',
  /** Pago combinado: dos o tres entre efectivo, tarjeta y transferencia (el reparto va en `pagos`). */
  MIXTO: 'MIXTO',
} as const;
export type MetodoPago = (typeof MetodoPago)[keyof typeof MetodoPago];

export const EstadoVenta = { COMPLETADA: 'COMPLETADA', ANULADA: 'ANULADA' } as const;
export type EstadoVenta = (typeof EstadoVenta)[keyof typeof EstadoVenta];

export const EstadoCaja = { ABIERTA: 'ABIERTA', CERRADA: 'CERRADA' } as const;
export type EstadoCaja = (typeof EstadoCaja)[keyof typeof EstadoCaja];

/** Tasas de ITBIS permitidas por producto (porcentaje entero). */
export const TASAS_ITBIS = [0, 18] as const;
export type TasaItbis = (typeof TASAS_ITBIS)[number];

/** Zona horaria del negocio: "hoy" y los reportes diarios se calculan aquí. */
export const ZONA_HORARIA = 'America/Santo_Domingo';
