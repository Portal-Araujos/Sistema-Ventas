-- Simulador de ventas: detalle de la cotización en la venta y marca de obsequio en cada prenda.
-- Solo agrega columnas; las ventas y pedidos existentes quedan igual.
ALTER TABLE "ventas" ADD COLUMN "cotizacion" JSONB;
ALTER TABLE "detalles_pedido" ADD COLUMN "es_obsequio" BOOLEAN NOT NULL DEFAULT false;
