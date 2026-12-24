-- Configuración comercial: precios por producto y plazos de crédito.
-- Solo crea tablas nuevas; no modifica ni borra datos existentes.
CREATE TABLE "precios_productos" (
    "id" SERIAL NOT NULL,
    "sku_textil_id" INTEGER,
    "electro_id" INTEGER,
    "precio_credito" DECIMAL(12,2),
    "precio_contado" DECIMAL(12,2),
    "costo" DECIMAL(12,2),
    "actualizado_por_id" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "precios_productos_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "precios_productos_un_producto" CHECK (("sku_textil_id" IS NULL) <> ("electro_id" IS NULL)),
    CONSTRAINT "precios_productos_positivos" CHECK ("precio_credito" > 0 AND "precio_contado" > 0 AND "costo" >= 0)
);

CREATE TABLE "plazos_credito" (
    "meses" INTEGER NOT NULL,
    "porcentaje_textil" DECIMAL(6,2),
    "porcentaje_electro" DECIMAL(6,2),
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plazos_credito_pkey" PRIMARY KEY ("meses"),
    CONSTRAINT "plazos_credito_validos" CHECK ("meses" BETWEEN 1 AND 120 AND "porcentaje_textil" >= 0 AND "porcentaje_electro" >= 0)
);

CREATE UNIQUE INDEX "precios_productos_sku_textil_id_key" ON "precios_productos"("sku_textil_id");
CREATE UNIQUE INDEX "precios_productos_electro_id_key" ON "precios_productos"("electro_id");

ALTER TABLE "precios_productos" ADD CONSTRAINT "precios_productos_sku_textil_id_fkey" FOREIGN KEY ("sku_textil_id") REFERENCES "catalogo_sku"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "precios_productos" ADD CONSTRAINT "precios_productos_electro_id_fkey" FOREIGN KEY ("electro_id") REFERENCES "CatalogoElectro"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "precios_productos" ADD CONSTRAINT "precios_productos_actualizado_por_id_fkey" FOREIGN KEY ("actualizado_por_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
