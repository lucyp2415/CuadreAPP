import type { MetodoDinero } from '@cuadre/shared';

/** Métodos que entran en un pago combinado (el fiado no). */
export const PARTES = ['EFECTIVO', 'TARJETA', 'TRANSFERENCIA'] as const satisfies MetodoDinero[];
