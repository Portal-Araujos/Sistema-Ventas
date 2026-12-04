ALTER TABLE "billetes_campanas" ADD COLUMN "compra_base" DECIMAL(12,2) NOT NULL DEFAULT 10, ADD COLUMN "beneficio_por_tramo" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "billetes_campanas" ADD CONSTRAINT "billetes_campanas_regla_positiva" CHECK ("compra_base" > 0 AND "beneficio_por_tramo" > 0);
