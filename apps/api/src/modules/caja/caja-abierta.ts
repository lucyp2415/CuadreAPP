import type { Prisma } from '../../generated/prisma/client';

/**
 * Caja abierta del negocio a la que se liga una venta, gasto o abono, o `null` si no hay.
 *
 * Se lee con `FOR SHARE` dentro de la transacción del movimiento: si alguien está cerrando la
 * caja (que la toma con `FOR UPDATE`), el movimiento espera y, cuando el cierre termina, ya no
 * la encuentra abierta. Así ningún movimiento queda en una caja después de calcular su cuadre.
 */
export async function cajaAbiertaId(
  tx: Prisma.TransactionClient,
  negocioId: string,
): Promise<string | null> {
  const filas = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "SesionCaja"
    WHERE "negocioId" = ${negocioId} AND estado = 'ABIERTA'
    FOR SHARE`;
  return filas[0]?.id ?? null;
}
