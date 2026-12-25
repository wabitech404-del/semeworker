-- AlterTable
ALTER TABLE "card_funding" ADD COLUMN     "operation_id" UUID;

-- CreateIndex
CREATE INDEX "card_funding_operation_id_idx" ON "card_funding"("operation_id");

-- AddForeignKey
ALTER TABLE "card_funding" ADD CONSTRAINT "card_funding_operation_id_fkey" FOREIGN KEY ("operation_id") REFERENCES "financial_operations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
