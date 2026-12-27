-- Sin rol, toda cuenta entra al panel: las de distribuidor deben desaparecer antes
DELETE FROM "users" WHERE "role" <> 'ADMIN';

-- DropForeignKey
ALTER TABLE "lesson_progress" DROP CONSTRAINT "lesson_progress_lesson_id_fkey";

-- DropForeignKey
ALTER TABLE "lesson_progress" DROP CONSTRAINT "lesson_progress_user_id_fkey";

-- DropForeignKey
ALTER TABLE "orders" DROP CONSTRAINT "orders_user_id_fkey";

-- DropIndex
DROP INDEX "orders_user_id_created_at_idx";

-- AlterTable
ALTER TABLE "orders" DROP COLUMN "user_id",
ALTER COLUMN "customer_name" DROP NOT NULL;

-- AlterTable
ALTER TABLE "users" DROP COLUMN "city",
DROP COLUMN "consent_at",
DROP COLUMN "consent_ip",
DROP COLUMN "consent_version",
DROP COLUMN "phone",
DROP COLUMN "role";

-- DropTable
DROP TABLE "lesson_progress";

-- DropEnum
DROP TYPE "UserRole";

