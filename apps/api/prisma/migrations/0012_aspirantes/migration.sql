-- La capacitación de quien quiere empezar a vender: una sola
ALTER TABLE "courses" ADD COLUMN "initial" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX "courses_initial_key" ON "courses"("initial") WHERE "initial";

-- Quien la vio y se registró
CREATE TABLE "applicants" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "document" TEXT NOT NULL,
    "trained" BOOLEAN NOT NULL DEFAULT false,
    "answers" JSONB NOT NULL DEFAULT '[]',
    "policy" TEXT NOT NULL,
    "status" "ReferralStatus" NOT NULL DEFAULT 'NEW',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "applicants_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "applicants_document_phone_key" ON "applicants"("document", "phone");
CREATE INDEX "applicants_phone_created_at_idx" ON "applicants"("phone", "created_at");
CREATE INDEX "applicants_status_created_at_idx" ON "applicants"("status", "created_at");
CREATE INDEX "applicants_created_at_idx" ON "applicants"("created_at");
