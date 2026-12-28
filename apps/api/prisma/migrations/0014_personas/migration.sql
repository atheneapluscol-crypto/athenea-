-- Cada persona entra al panel con su propio código. La versión anterior sigue sirviendo: solo mira la cuenta más antigua, la del dueño
CREATE TYPE "UserRole" AS ENUM ('OWNER', 'DEVELOPER', 'MEMBER');
ALTER TABLE "users" ADD COLUMN "role" "UserRole" NOT NULL DEFAULT 'MEMBER',
    ADD COLUMN "color" INTEGER NOT NULL DEFAULT 0,
    -- Los cuatro primeros signos del código: dicen de quién es sin probar uno por uno. El resto solo se guarda cifrado
    ADD COLUMN "code_start" TEXT,
    ALTER COLUMN "email" DROP NOT NULL;
CREATE UNIQUE INDEX "users_code_start_key" ON "users"("code_start");
UPDATE "users" SET "role" = 'OWNER' WHERE "id" = (SELECT "id" FROM "users" ORDER BY "created_at" LIMIT 1);

-- Quién guardó de último y quién lo revisó. Va el nombre, no la cuenta: si la persona se va, queda dicho
ALTER TABLE "products" ADD COLUMN "updated_by" TEXT, ADD COLUMN "reviewed_at" TIMESTAMPTZ(3), ADD COLUMN "reviewed_by" TEXT;
CREATE INDEX "products_sin_revisar_idx" ON "products"("position", "id") WHERE "reviewed_at" IS NULL;
