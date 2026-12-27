-- Copia propia de cada imagen que se enlaza en el sitio, ya convertida a varios tamaños.
CREATE TABLE "images" (
    "source" TEXT NOT NULL,
    "url" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "next_try_at" TIMESTAMPTZ(3),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "images_pkey" PRIMARY KEY ("source")
);
