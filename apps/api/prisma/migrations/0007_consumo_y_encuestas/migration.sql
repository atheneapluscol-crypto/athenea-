-- Cuántas personas ven cada video o guía, y qué responden al terminar
CREATE TABLE "lesson_views" (
    "lesson_id" UUID NOT NULL,
    "visitor_id" UUID NOT NULL,
    "opened_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),
    CONSTRAINT "lesson_views_pkey" PRIMARY KEY ("lesson_id", "visitor_id")
);
CREATE TABLE "survey_answers" (
    "course_id" UUID NOT NULL,
    "visitor_id" UUID NOT NULL,
    "answers" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "survey_answers_pkey" PRIMARY KEY ("course_id", "visitor_id")
);
CREATE INDEX "survey_answers_course_id_created_at_idx" ON "survey_answers"("course_id", "created_at");
ALTER TABLE "lesson_views" ADD CONSTRAINT "lesson_views_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "survey_answers" ADD CONSTRAINT "survey_answers_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Las capacitaciones que ya existen empiezan con la misma encuesta que las nuevas
ALTER TABLE "courses" ADD COLUMN "survey" JSONB NOT NULL DEFAULT '[]';
UPDATE "courses" SET "survey" = '[{"id":"sirvio","kind":"scale","text":"¿Qué tanto te sirvió?"},{"id":"listo","kind":"choice","text":"¿Ya te sientes listo para vender con esto?","options":["Sí, ya mismo","Casi, me faltan cosas","Todavía no"]},{"id":"falto","kind":"text","text":"¿Qué te gustaría que explicáramos mejor?"}]';
