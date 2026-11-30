-- Tablas del módulo de Marketing (cartera / semaforización).
-- Idempotente: las tablas pueden ya existir si se sincronizó con `prisma db push`.

CREATE TABLE IF NOT EXISTS "marketing_cargas" (
    "id" TEXT NOT NULL,
    "nombre_archivo" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "total_registros" INTEGER NOT NULL,
    "creado_por_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "semana_numero" INTEGER,
    "mes" INTEGER,
    "anio" INTEGER,
    CONSTRAINT "marketing_cargas_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "marketing_cargas_creado_por_id_fkey" FOREIGN KEY ("creado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "marketing_cargas_activo_created_at_idx" ON "marketing_cargas"("activo", "created_at");

CREATE TABLE IF NOT EXISTS "marketing_clientes" (
    "id" TEXT NOT NULL,
    "carga_id" TEXT NOT NULL,
    "fila" INTEGER NOT NULL,
    "identificacion" TEXT NOT NULL,
    "nombre_cliente" TEXT NOT NULL,
    "num_documento" TEXT NOT NULL DEFAULT '',
    "fecha_emision" TEXT NOT NULL DEFAULT '',
    "fecha_vence" TEXT NOT NULL DEFAULT '',
    "total" TEXT NOT NULL DEFAULT '',
    "ctas" TEXT NOT NULL DEFAULT '',
    "abonado" TEXT NOT NULL DEFAULT '',
    "cob" TEXT NOT NULL DEFAULT '',
    "saldo" TEXT NOT NULL DEFAULT '',
    "ven" TEXT NOT NULL DEFAULT '',
    "dias" TEXT NOT NULL DEFAULT '',
    "movil" TEXT NOT NULL,
    "vendedor" TEXT NOT NULL,
    "cuota" TEXT NOT NULL DEFAULT '',
    "saldo_fecha" TEXT NOT NULL DEFAULT '',
    "categoria_origen" TEXT NOT NULL DEFAULT '',
    "provincia" TEXT NOT NULL,
    "ciudad" TEXT NOT NULL,
    "direccion" TEXT NOT NULL,
    CONSTRAINT "marketing_clientes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "marketing_clientes_carga_id_fkey" FOREIGN KEY ("carga_id") REFERENCES "marketing_cargas"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "marketing_clientes_carga_id_idx" ON "marketing_clientes"("carga_id");

CREATE TABLE IF NOT EXISTS "marketing_auditoria" (
    "id" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "carga_id" TEXT,
    "nombre_archivo" TEXT,
    "detalles" TEXT,
    "usuario_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "marketing_auditoria_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "marketing_auditoria_carga_id_fkey" FOREIGN KEY ("carga_id") REFERENCES "marketing_cargas"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "marketing_auditoria_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "marketing_auditoria_created_at_idx" ON "marketing_auditoria"("created_at");
