-- Quién ofrece cada opción de un producto de la Tienda y de qué bodega sale. Solo se ve en el panel
ALTER TABLE "variants" ADD COLUMN "sku" TEXT, ADD COLUMN "supplier" TEXT, ADD COLUMN "warehouse" TEXT;
ALTER TABLE "order_items" ADD COLUMN "source" TEXT;
-- Lo que se le hace a una carga mientras se revisa, por SKU: sus fotos, si se deja por fuera y si sus opciones se separan
ALTER TABLE "import_jobs" ADD COLUMN "edits" JSONB NOT NULL DEFAULT '{}';

-- El SKU es interno: deja de estar en el texto con el que se busca en la página, y el panel lo busca aparte, con el proveedor y la bodega
UPDATE "products" p SET "search_text" = rtrim(left(p."search_text", length(p."search_text") - length(k.word)))
FROM (SELECT "id", btrim(regexp_replace(lower("sku"), '[^a-z0-9]+', ' ', 'g')) AS word FROM "products") k
WHERE k."id" = p."id" AND k.word <> '' AND right(p."search_text", length(k.word)) = k.word;
ALTER TABLE "products" ADD COLUMN "internal_text" TEXT NOT NULL DEFAULT '';
UPDATE "products" SET "internal_text" = ' ' || regexp_replace(lower("sku"), '[^a-z0-9]+', ' ', 'g');
CREATE INDEX "products_internal_text_idx" ON "products" USING GIN ("internal_text" gin_trgm_ops);
