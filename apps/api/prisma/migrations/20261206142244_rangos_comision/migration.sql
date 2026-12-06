-- CreateTable
CREATE TABLE "RangoComision" (
    "id" TEXT NOT NULL,
    "negocioId" TEXT NOT NULL,
    "desde" INTEGER NOT NULL,
    "comisionPct" INTEGER NOT NULL,

    CONSTRAINT "RangoComision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RangoComision_negocioId_desde_key" ON "RangoComision"("negocioId", "desde");

-- AddForeignKey
ALTER TABLE "RangoComision" ADD CONSTRAINT "RangoComision_negocioId_fkey" FOREIGN KEY ("negocioId") REFERENCES "Negocio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
