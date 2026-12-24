-- Configuración comercial: precio sobre el que se aplica el porcentaje de los plazos, por bodega.
-- Solo crea un tipo y una tabla nueva; no modifica ni borra datos existentes.
-- Sin fila para una bodega, se usa el precio a crédito.
CREATE TYPE "BasePlazo" AS ENUM ('CREDITO', 'COSTO');

CREATE TABLE "bases_plazo" (
    "linea" "LineaProducto" NOT NULL,
    "base" "BasePlazo" NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bases_plazo_pkey" PRIMARY KEY ("linea")
);
