-- Las sesiones que se programaron juntas, una por semana, se pueden cambiar juntas
ALTER TABLE "live_sessions" ADD COLUMN "series_id" UUID;
CREATE INDEX "live_sessions_series_id_starts_at_idx" ON "live_sessions"("series_id", "starts_at");

-- Pendientes del equipo, solo en el panel
CREATE TABLE "tasks" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "day" VARCHAR(10) NOT NULL,
    "time" VARCHAR(5),
    "done" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "tasks_done_day_idx" ON "tasks"("done", "day");
