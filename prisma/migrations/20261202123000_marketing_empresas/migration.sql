CREATE TABLE "marketing_empresas" ("id" TEXT PRIMARY KEY, "nombre" TEXT NOT NULL UNIQUE);
INSERT INTO "marketing_empresas" ("id", "nombre") VALUES ('principal', 'Empresa principal');
ALTER TABLE "marketing_cargas" ADD COLUMN "empresa_id" TEXT NOT NULL DEFAULT 'principal';
ALTER TABLE "marketing_cargas" ADD CONSTRAINT "marketing_cargas_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "marketing_empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "marketing_cargas_empresa_id_idx" ON "marketing_cargas" ("empresa_id");
