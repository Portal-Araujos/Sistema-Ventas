CREATE TABLE "marketing_fragmentos_carga" (
  "carga_temporal" TEXT NOT NULL,
  "usuario_id" TEXT NOT NULL,
  "indice" INTEGER NOT NULL,
  "datos" BYTEA NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "marketing_fragmentos_carga_pkey" PRIMARY KEY ("carga_temporal", "indice")
);
CREATE INDEX "marketing_fragmentos_carga_created_at_idx" ON "marketing_fragmentos_carga"("created_at");
