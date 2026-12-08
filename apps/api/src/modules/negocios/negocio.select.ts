import type { NegocioDatos } from '@cuadre/shared';

/** Campos del negocio que se devuelven al frontend (forma `NegocioDatos`). */
export const NEGOCIO_SELECT = {
  id: true,
  nombre: true,
  rnc: true,
  telefono: true,
  direccion: true,
  preciosIncluyenItbis: true,
  permitirVentaSinStock: true,
  diasCambio: true,
  usaFiado: true,
} as const satisfies Record<keyof NegocioDatos, true>;
