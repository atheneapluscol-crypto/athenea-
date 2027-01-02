-- Cada conversación queda unida al número con el que esa persona se registró. Quien pide ayuda sin registro tiene la suya aparte.
ALTER TABLE "support_threads" ADD COLUMN "phone" TEXT;
UPDATE "support_threads" t SET "phone" = (SELECT a."phone" FROM "applicants" a WHERE a."document" = t."document" ORDER BY a."created_at", a."id" LIMIT 1) WHERE t."registered";

CREATE UNIQUE INDEX "support_threads_document_registered_key" ON "support_threads"("document", "registered");
DROP INDEX "support_threads_document_key";

-- Se vuelve a entrar una vez con los dos datos
UPDATE "support_sessions" SET "expires_at" = CURRENT_TIMESTAMP WHERE "registered";
