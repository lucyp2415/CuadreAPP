-- AlterTable
ALTER TABLE "Cliente" ADD COLUMN     "activo" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Venta" ADD COLUMN     "descuentoPct" INTEGER NOT NULL DEFAULT 0;

-- Una sola caja abierta por negocio (sección 3). Prisma no expresa índices parciales: va a mano.
CREATE UNIQUE INDEX "SesionCaja_una_abierta_por_negocio" ON "SesionCaja"("negocioId") WHERE "estado" = 'ABIERTA';
