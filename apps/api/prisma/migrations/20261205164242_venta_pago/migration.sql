-- AlterEnum
ALTER TYPE "MetodoPago" ADD VALUE 'MIXTO';

-- CreateTable
CREATE TABLE "VentaPago" (
    "id" TEXT NOT NULL,
    "negocioId" TEXT NOT NULL,
    "ventaId" TEXT NOT NULL,
    "metodo" "MetodoPago" NOT NULL,
    "monto" INTEGER NOT NULL,

    CONSTRAINT "VentaPago_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VentaPago_negocioId_metodo_idx" ON "VentaPago"("negocioId", "metodo");

-- CreateIndex
CREATE UNIQUE INDEX "VentaPago_ventaId_metodo_key" ON "VentaPago"("ventaId", "metodo");

-- AddForeignKey
ALTER TABLE "VentaPago" ADD CONSTRAINT "VentaPago_negocioId_fkey" FOREIGN KEY ("negocioId") REFERENCES "Negocio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VentaPago" ADD CONSTRAINT "VentaPago_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "Venta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Las ventas que ya existían se pagaron con un solo método: una fila con el total.
INSERT INTO "VentaPago" ("id", "negocioId", "ventaId", "metodo", "monto")
SELECT gen_random_uuid()::text, v."negocioId", v."id", v."metodoPago", v."total"
FROM "Venta" v;

