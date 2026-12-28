-- Qué cambió cada persona, con el antes y el después. Lo anterior a esto se queda sin detalle y no se muestra.
-- El nombre se anota: si la persona se va, queda dicho quién fue
ALTER TABLE "audit_logs" ADD COLUMN "actor_name" TEXT, ADD COLUMN "action" TEXT, ADD COLUMN "kind" TEXT,
    ADD COLUMN "subject_id" UUID, ADD COLUMN "subject" TEXT, ADD COLUMN "changes" JSONB NOT NULL DEFAULT '[]';
CREATE INDEX "audit_logs_historial_idx" ON "audit_logs"("id") WHERE "kind" IS NOT NULL;
CREATE INDEX "audit_logs_de_quien_idx" ON "audit_logs"("actor_id", "id") WHERE "kind" IS NOT NULL;
