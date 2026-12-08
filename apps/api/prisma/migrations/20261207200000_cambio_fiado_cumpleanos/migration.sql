-- AlterTable
ALTER TABLE "Cliente" ADD COLUMN     "cumpleanos" TEXT;

-- AlterTable
ALTER TABLE "Negocio" ADD COLUMN     "diasCambio" INTEGER NOT NULL DEFAULT 5,
ADD COLUMN     "usaFiado" BOOLEAN NOT NULL DEFAULT true;

