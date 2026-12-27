-- La foto va en la base: es una sola, pequeña, y así no depende del almacén de imágenes
ALTER TABLE "users" ADD COLUMN "photo" BYTEA, ADD COLUMN "photo_at" TIMESTAMPTZ(3), ADD COLUMN "preferences" JSONB NOT NULL DEFAULT '{}';
