-- Configuración comercial: promociones y obsequios autorizados.
-- Solo crea tipos y tablas nuevas; no modifica ni borra datos existentes.
CREATE TYPE "LineaProducto" AS ENUM ('TEXTIL', 'ELECTRO');
CREATE TYPE "TipoDescuento" AS ENUM ('PORCENTAJE', 'MONTO');
CREATE TYPE "ModalidadPromocion" AS ENUM ('AMBAS', 'CREDITO', 'CONTADO');

CREATE TABLE "promociones" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo_descuento" "TipoDescuento" NOT NULL,
    "valor" DECIMAL(12,2) NOT NULL,
    "modalidad" "ModalidadPromocion" NOT NULL DEFAULT 'AMBAS',
    "fecha_inicio" DATE NOT NULL,
    "fecha_fin" DATE NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_por_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "promociones_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "promociones_valor_valido" CHECK ("valor" > 0 AND ("tipo_descuento" = 'MONTO' OR "valor" < 100)),
    CONSTRAINT "promociones_fechas_validas" CHECK ("fecha_fin" >= "fecha_inicio")
);

CREATE TABLE "promociones_alcance" (
    "id" SERIAL NOT NULL,
    "promocion_id" INTEGER NOT NULL,
    "linea" "LineaProducto" NOT NULL,
    "tipo" TEXT,
    "sku_textil_id" INTEGER,
    "electro_id" INTEGER,

    CONSTRAINT "promociones_alcance_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "promociones_alcance_un_destino" CHECK (num_nonnulls("tipo", "sku_textil_id", "electro_id") <= 1),
    CONSTRAINT "promociones_alcance_linea" CHECK (("sku_textil_id" IS NULL OR "linea" = 'TEXTIL') AND ("electro_id" IS NULL OR "linea" = 'ELECTRO'))
);

CREATE TABLE "obsequios" (
    "id" SERIAL NOT NULL,
    "desde" DECIMAL(12,2) NOT NULL,
    "hasta" DECIMAL(12,2),
    "sku_textil_id" INTEGER,
    "electro_id" INTEGER,
    "cantidad" INTEGER NOT NULL DEFAULT 1,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_por_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "obsequios_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "obsequios_un_producto" CHECK (("sku_textil_id" IS NULL) <> ("electro_id" IS NULL)),
    CONSTRAINT "obsequios_rango_valido" CHECK ("desde" > 0 AND "hasta" >= "desde" AND "cantidad" > 0)
);

CREATE INDEX "promociones_alcance_promocion_id_idx" ON "promociones_alcance"("promocion_id");

ALTER TABLE "promociones" ADD CONSTRAINT "promociones_creado_por_id_fkey" FOREIGN KEY ("creado_por_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "promociones_alcance" ADD CONSTRAINT "promociones_alcance_promocion_id_fkey" FOREIGN KEY ("promocion_id") REFERENCES "promociones"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "promociones_alcance" ADD CONSTRAINT "promociones_alcance_sku_textil_id_fkey" FOREIGN KEY ("sku_textil_id") REFERENCES "catalogo_sku"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "promociones_alcance" ADD CONSTRAINT "promociones_alcance_electro_id_fkey" FOREIGN KEY ("electro_id") REFERENCES "CatalogoElectro"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "obsequios" ADD CONSTRAINT "obsequios_sku_textil_id_fkey" FOREIGN KEY ("sku_textil_id") REFERENCES "catalogo_sku"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "obsequios" ADD CONSTRAINT "obsequios_electro_id_fkey" FOREIGN KEY ("electro_id") REFERENCES "CatalogoElectro"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "obsequios" ADD CONSTRAINT "obsequios_creado_por_id_fkey" FOREIGN KEY ("creado_por_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
