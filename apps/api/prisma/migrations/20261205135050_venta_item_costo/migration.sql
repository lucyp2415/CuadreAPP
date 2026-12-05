-- AlterTable
ALTER TABLE "VentaItem" ADD COLUMN     "costoUnit" INTEGER;

-- Ventas anteriores: se toma el costo actual del producto como mejor estimado.
UPDATE "VentaItem" vi SET "costoUnit" = p.costo FROM "Producto" p WHERE vi."productoId" = p.id;
