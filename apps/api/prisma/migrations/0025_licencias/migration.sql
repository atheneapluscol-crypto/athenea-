-- Lo que cada persona tiene activo: nace al entregar un pedido de una cuenta o un plan, o la agrega el equipo.
CREATE TABLE "licenses" (
  "id" UUID NOT NULL,
  "document" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "plan" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "starts_on" DATE NOT NULL,
  "expires_on" DATE,
  "order_code" TEXT,
  "item_id" UUID,
  "unit" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "licenses_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "licenses_document_idx" ON "licenses"("document");
CREATE INDEX "licenses_order_code_idx" ON "licenses"("order_code");
-- Entregar dos veces el mismo pedido no la repite
CREATE UNIQUE INDEX "licenses_item_id_unit_key" ON "licenses"("item_id", "unit");
ALTER TABLE "licenses" ADD CONSTRAINT "licenses_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "order_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
