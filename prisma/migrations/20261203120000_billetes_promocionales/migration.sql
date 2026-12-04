-- CreateEnum
CREATE TYPE "EstadoBillete" AS ENUM ('DISPONIBLE', 'ASIGNADO', 'PENDIENTE_FACTURACION', 'ACTIVADO', 'BLOQUEADO', 'CANJEADO', 'ANULADO', 'EXTRAVIADO');

-- CreateEnum
CREATE TYPE "TipoCaducidadBillete" AS ENUM ('SIN_CADUCIDAD', 'FECHA_FIJA', 'DIAS_DESDE_ACTIVACION');

-- CreateTable
CREATE TABLE "billetes_campanas" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "porcentaje_maximo" DECIMAL(5,2) NOT NULL,
    "monto_maximo" DECIMAL(12,2) NOT NULL,
    "alerta_auditoria_horas" INTEGER NOT NULL,
    "creado_por_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billetes_campanas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billetes_lotes" (
    "id" TEXT NOT NULL,
    "campana_id" TEXT NOT NULL,
    "denominacion" INTEGER NOT NULL,
    "consecutivo_inicio" INTEGER NOT NULL,
    "consecutivo_fin" INTEGER NOT NULL,
    "tipo_caducidad" "TipoCaducidadBillete" NOT NULL DEFAULT 'SIN_CADUCIDAD',
    "fecha_caducidad" DATE,
    "dias_caducidad" INTEGER,
    "creado_por_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billetes_lotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billetes_promocionales" (
    "id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "denominacion" INTEGER NOT NULL,
    "consecutivo" INTEGER NOT NULL,
    "estado" "EstadoBillete" NOT NULL DEFAULT 'DISPONIBLE',
    "estado_anterior_bloqueo" "EstadoBillete",
    "lote_id" TEXT NOT NULL,
    "vendedor_actual_id" TEXT,
    "venta_id" TEXT,
    "pedido_id" TEXT,
    "institucion_id" TEXT,
    "cliente_nombre" TEXT,
    "cliente_cedula" TEXT,
    "monto_venta_snapshot" DECIMAL(12,2),
    "monto_otorgado" DECIMAL(12,2),
    "porcentaje_otorgado" DECIMAL(9,4),
    "fecha_activacion" TIMESTAMP(3),
    "fecha_caducidad" DATE,
    "motivo_bloqueo" TEXT,
    "canje_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billetes_promocionales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billetes_movimientos" (
    "id" TEXT NOT NULL,
    "billete_id" TEXT NOT NULL,
    "tipo_movimiento" TEXT NOT NULL,
    "estado_anterior" "EstadoBillete",
    "estado_nuevo" "EstadoBillete",
    "usuario_origen_id" TEXT,
    "usuario_destino_id" TEXT,
    "ejecutado_por_id" TEXT NOT NULL,
    "novedad" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billetes_movimientos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billetes_canjes" (
    "id" TEXT NOT NULL,
    "fecha_reclamo" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "persona_reclama" TEXT NOT NULL,
    "telefono" TEXT NOT NULL,
    "total_canjeado" DECIMAL(12,2) NOT NULL,
    "descripcion_entrega" TEXT,
    "novedad" TEXT,
    "sku_referencia_id" INTEGER,
    "usuario_cajero_id" TEXT NOT NULL,

    CONSTRAINT "billetes_canjes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "billetes_lotes_campana_id_idx" ON "billetes_lotes"("campana_id");

-- CreateIndex
CREATE UNIQUE INDEX "billetes_promocionales_codigo_key" ON "billetes_promocionales"("codigo");

-- CreateIndex
CREATE INDEX "billetes_promocionales_vendedor_actual_id_estado_idx" ON "billetes_promocionales"("vendedor_actual_id", "estado");

-- CreateIndex
CREATE INDEX "billetes_promocionales_venta_id_estado_idx" ON "billetes_promocionales"("venta_id", "estado");

-- CreateIndex
CREATE INDEX "billetes_promocionales_pedido_id_idx" ON "billetes_promocionales"("pedido_id");

-- CreateIndex
CREATE INDEX "billetes_promocionales_canje_id_idx" ON "billetes_promocionales"("canje_id");

-- CreateIndex
CREATE UNIQUE INDEX "billetes_promocionales_denominacion_consecutivo_key" ON "billetes_promocionales"("denominacion", "consecutivo");

-- CreateIndex
CREATE INDEX "billetes_movimientos_billete_id_created_at_idx" ON "billetes_movimientos"("billete_id", "created_at");

-- CreateIndex
CREATE INDEX "billetes_canjes_usuario_cajero_id_fecha_reclamo_idx" ON "billetes_canjes"("usuario_cajero_id", "fecha_reclamo");

-- AddForeignKey
ALTER TABLE "billetes_campanas" ADD CONSTRAINT "billetes_campanas_creado_por_id_fkey" FOREIGN KEY ("creado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billetes_lotes" ADD CONSTRAINT "billetes_lotes_campana_id_fkey" FOREIGN KEY ("campana_id") REFERENCES "billetes_campanas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billetes_lotes" ADD CONSTRAINT "billetes_lotes_creado_por_id_fkey" FOREIGN KEY ("creado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billetes_promocionales" ADD CONSTRAINT "billetes_promocionales_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "billetes_lotes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billetes_promocionales" ADD CONSTRAINT "billetes_promocionales_vendedor_actual_id_fkey" FOREIGN KEY ("vendedor_actual_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billetes_promocionales" ADD CONSTRAINT "billetes_promocionales_venta_id_fkey" FOREIGN KEY ("venta_id") REFERENCES "ventas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billetes_promocionales" ADD CONSTRAINT "billetes_promocionales_pedido_id_fkey" FOREIGN KEY ("pedido_id") REFERENCES "pedidos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billetes_promocionales" ADD CONSTRAINT "billetes_promocionales_institucion_id_fkey" FOREIGN KEY ("institucion_id") REFERENCES "instituciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billetes_promocionales" ADD CONSTRAINT "billetes_promocionales_canje_id_fkey" FOREIGN KEY ("canje_id") REFERENCES "billetes_canjes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billetes_movimientos" ADD CONSTRAINT "billetes_movimientos_billete_id_fkey" FOREIGN KEY ("billete_id") REFERENCES "billetes_promocionales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billetes_movimientos" ADD CONSTRAINT "billetes_movimientos_usuario_origen_id_fkey" FOREIGN KEY ("usuario_origen_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billetes_movimientos" ADD CONSTRAINT "billetes_movimientos_usuario_destino_id_fkey" FOREIGN KEY ("usuario_destino_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billetes_movimientos" ADD CONSTRAINT "billetes_movimientos_ejecutado_por_id_fkey" FOREIGN KEY ("ejecutado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billetes_canjes" ADD CONSTRAINT "billetes_canjes_sku_referencia_id_fkey" FOREIGN KEY ("sku_referencia_id") REFERENCES "catalogo_sku"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billetes_canjes" ADD CONSTRAINT "billetes_canjes_usuario_cajero_id_fkey" FOREIGN KEY ("usuario_cajero_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
