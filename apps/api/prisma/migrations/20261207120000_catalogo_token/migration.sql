-- AlterTable
ALTER TABLE "Negocio" ADD COLUMN     "catalogoToken" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Negocio_catalogoToken_key" ON "Negocio"("catalogoToken");

