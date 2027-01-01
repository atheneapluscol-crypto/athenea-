-- El asistente del panel: lo que hay en Dropi, comparado con el catálogo. Nada de esto cambia el catálogo hasta que alguien lo aprueba
CREATE TABLE "supply_reports" (
    "id" UUID NOT NULL,
    "stocked" BOOLEAN NOT NULL,
    "rows" INTEGER NOT NULL,
    "seen_at" TIMESTAMPTZ(3),
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "supply_reports_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "supply_changes" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'PENDING',
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "supplier" TEXT NOT NULL,
    "product_id" UUID,
    "before" JSONB NOT NULL DEFAULT '{}',
    "after" JSONB NOT NULL DEFAULT '{}',
    "odd" BOOLEAN NOT NULL DEFAULT false,
    "since" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "row" JSONB,
    "undo" JSONB,
    "batch" UUID,
    "decided_by" TEXT,
    "decided_at" TIMESTAMPTZ(3),
    "docs" UUID[] DEFAULT ARRAY[]::UUID[],

    CONSTRAINT "supply_changes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "supply_changes_state_kind_supplier_id_idx" ON "supply_changes"("state", "kind", "supplier", "id");
CREATE INDEX "supply_changes_sku_kind_idx" ON "supply_changes"("sku", "kind");
CREATE INDEX "supply_changes_batch_idx" ON "supply_changes"("batch");
CREATE UNIQUE INDEX "supply_changes_pending_key" ON "supply_changes"("sku", "kind") WHERE "state" = 'PENDING';

-- Cuánto tiene cada proveedor, sin leer todo el catálogo
CREATE INDEX "variants_supplier_idx" ON "variants"("supplier");

CREATE INDEX "supply_changes_docs_idx" ON "supply_changes" USING GIN ("docs");

-- Lo que se habla con el asistente: cada persona del panel tiene su conversación, y lo que manda el bot llega ahí
CREATE TABLE "assistant_messages" (
    "id" UUID NOT NULL,
    "key" UUID,
    "user_id" UUID NOT NULL,
    "who" TEXT NOT NULL,
    "body" JSONB NOT NULL,
    "working" BOOLEAN NOT NULL DEFAULT false,
    "file" BYTEA,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assistant_messages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "assistant_messages_key_key" ON "assistant_messages"("key");
CREATE INDEX "assistant_messages_user_id_id_idx" ON "assistant_messages"("user_id", "id");
ALTER TABLE "assistant_messages" ADD CONSTRAINT "assistant_messages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
