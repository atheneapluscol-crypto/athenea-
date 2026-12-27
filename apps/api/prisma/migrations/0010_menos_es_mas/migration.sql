-- La página nunca pide nombre, teléfono ni nota en una consulta: esos datos llegan por el chat
ALTER TABLE "orders" DROP COLUMN "customer_name", DROP COLUMN "customer_phone", DROP COLUMN "note";

-- Índices de tablas pequeñas que nadie consulta por fecha: solo hacían más lento guardar
DROP INDEX "users_created_at_idx";
DROP INDEX "sessions_expires_at_idx";
DROP INDEX "import_jobs_created_at_idx";
DROP INDEX "audit_logs_created_at_idx";
