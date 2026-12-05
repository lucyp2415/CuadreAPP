import type { MetodoDinero } from '@cuadre/shared';

/** Métodos para abonos y gastos (nunca fiado), en el formato de `Opciones`. */
export const OPCIONES_METODO_DINERO = [
  { valor: 'EFECTIVO', label: 'Efectivo' },
  { valor: 'TARJETA', label: 'Tarjeta' },
  { valor: 'TRANSFERENCIA', label: 'Transferencia' },
] satisfies { valor: MetodoDinero; label: string }[];
