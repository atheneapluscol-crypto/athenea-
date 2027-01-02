-- Expand-and-contract: solo agrega columnas con default o nulas, tablas nuevas e índices.
ALTER TABLE "orders"
  ADD COLUMN "document" TEXT,
  ADD COLUMN "status" TEXT NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "status_note" TEXT,
  ADD COLUMN "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX "orders_document_created_at_idx" ON "orders"("document", "created_at" DESC);
CREATE INDEX "orders_status_created_at_idx" ON "orders"("status", "created_at" DESC);
CREATE INDEX "orders_document_trgm_idx" ON "orders" USING GIN ("document" gin_trgm_ops);

CREATE TABLE "support_threads" (
  "id" UUID NOT NULL,
  "document" TEXT NOT NULL,
  "registered" BOOLEAN NOT NULL DEFAULT false,
  "display_name" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "version" INTEGER NOT NULL DEFAULT 1,
  "unread_admin" INTEGER NOT NULL DEFAULT 0,
  "unread_user" INTEGER NOT NULL DEFAULT 0,
  "last_message" TEXT NOT NULL DEFAULT '',
  "last_sender" TEXT NOT NULL DEFAULT '',
  "last_message_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_threads_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "support_threads_document_key" ON "support_threads"("document");
CREATE INDEX "support_threads_status_last_message_at_id_idx" ON "support_threads"("status", "last_message_at" DESC, "id");
CREATE INDEX "support_threads_last_message_at_id_idx" ON "support_threads"("last_message_at" DESC, "id");
CREATE INDEX "support_threads_document_idx" ON "support_threads" USING GIN ("document" gin_trgm_ops);
CREATE INDEX "support_threads_display_name_idx" ON "support_threads" USING GIN ("display_name" gin_trgm_ops);

CREATE TABLE "support_messages" (
  "id" UUID NOT NULL,
  "thread_id" UUID NOT NULL,
  "sender" TEXT NOT NULL,
  "session_ref" TEXT,
  "author_id" UUID,
  "author_name" TEXT,
  "text" TEXT NOT NULL,
  "meta" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "support_messages_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "support_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "support_messages_thread_id_id_idx" ON "support_messages"("thread_id", "id");

CREATE TABLE "support_sessions" (
  "token_hash" TEXT NOT NULL,
  "thread_id" UUID NOT NULL,
  "document" TEXT NOT NULL,
  "registered" BOOLEAN NOT NULL DEFAULT false,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_sessions_pkey" PRIMARY KEY ("token_hash"),
  CONSTRAINT "support_sessions_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "support_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "support_sessions_thread_id_idx" ON "support_sessions"("thread_id");
CREATE INDEX "support_sessions_expires_at_idx" ON "support_sessions"("expires_at");
