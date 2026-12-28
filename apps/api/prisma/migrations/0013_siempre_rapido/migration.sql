-- Cada día que termina se cuenta una sola vez: los totales no dependen de cuántas consultas haya en la historia
CREATE TABLE "order_days" (
    "kind" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "name" TEXT NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "order_days_pkey" PRIMARY KEY ("kind", "day", "name")
);

-- Buscar un pedazo de palabra sin leer la tabla entera
CREATE INDEX "orders_code_idx" ON "orders" USING GIN ("code" gin_trgm_ops);
CREATE INDEX "order_items_product_name_idx" ON "order_items" USING GIN ("product_name" gin_trgm_ops);
CREATE INDEX "applicants_name_phone_document_idx" ON "applicants" USING GIN ("name" gin_trgm_ops, "phone" gin_trgm_ops, "document" gin_trgm_ops);
CREATE INDEX "referrals_code_name_referrer_name_phone_referrer_phone_idx" ON "referrals" USING GIN ("code" gin_trgm_ops, "name" gin_trgm_ops, "referrer_name" gin_trgm_ops, "phone" gin_trgm_ops, "referrer_phone" gin_trgm_ops);

-- La lista del panel, que ve todos los estados a la vez
CREATE INDEX "products_position_id_idx" ON "products"("position", "id");
-- Lo pendiente: solo tienen lo que falta. El esquema de Prisma no sabe decir el WHERE
CREATE INDEX "products_sin_foto_idx" ON "products"("position", "id") WHERE "image_urls" = '{}';
CREATE INDEX "variants_sin_precio_idx" ON "variants"("product_id") WHERE "price" IS NULL;
