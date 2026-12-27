-- La atención y la venta se llevan en WhatsApp: aquí solo queda el registro de lo que se preguntó
DROP INDEX "orders_status_created_at_idx";
ALTER TABLE "orders" DROP COLUMN "status";
DROP TYPE "OrderStatus";
