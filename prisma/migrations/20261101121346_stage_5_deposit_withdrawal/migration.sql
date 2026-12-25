/*
  Warnings:

  - A unique constraint covering the columns `[incoming_payment_id]` on the table `deposits` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "IncomingPaymentStatus" AS ENUM ('UNMATCHED', 'MATCHED', 'AMBIGUOUS', 'PROCESSED', 'IGNORED');

-- CreateEnum
CREATE TYPE "DepositVerificationMode" AS ENUM ('MANUAL', 'AUTOMATIC');

-- AlterTable
ALTER TABLE "deposits" ADD COLUMN     "incoming_payment_id" UUID,
ADD COLUMN     "sender_phone" VARCHAR(30),
ADD COLUMN     "transaction_message_encrypted" TEXT;

-- CreateTable
CREATE TABLE "payment_account_configs" (
    "id" UUID NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "account_name" VARCHAR(120) NOT NULL,
    "account_number" VARCHAR(80) NOT NULL,
    "instructions" VARCHAR(1000),
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "verification_mode" "DepositVerificationMode" NOT NULL DEFAULT 'MANUAL',
    "provider_integration_id" VARCHAR(160),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "payment_account_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incoming_payments" (
    "id" UUID NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "provider_transaction_id" VARCHAR(160) NOT NULL,
    "sender_phone" VARCHAR(30),
    "sender_name" VARCHAR(120),
    "receiver_account" VARCHAR(80) NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'ETB',
    "transaction_at" TIMESTAMPTZ(3) NOT NULL,
    "status" "IncomingPaymentStatus" NOT NULL DEFAULT 'UNMATCHED',
    "raw_payload" JSONB,
    "imported_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "incoming_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "payment_account_configs_method_key" ON "payment_account_configs"("method");

-- CreateIndex
CREATE INDEX "incoming_payments_status_transaction_at_idx" ON "incoming_payments"("status", "transaction_at");

-- CreateIndex
CREATE INDEX "incoming_payments_method_sender_phone_transaction_at_idx" ON "incoming_payments"("method", "sender_phone", "transaction_at");

-- CreateIndex
CREATE UNIQUE INDEX "incoming_payments_method_provider_transaction_id_key" ON "incoming_payments"("method", "provider_transaction_id");

-- CreateIndex
CREATE UNIQUE INDEX "deposits_incoming_payment_id_key" ON "deposits"("incoming_payment_id");

-- AddForeignKey
ALTER TABLE "deposits" ADD CONSTRAINT "deposits_incoming_payment_id_fkey" FOREIGN KEY ("incoming_payment_id") REFERENCES "incoming_payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposits" ADD CONSTRAINT "deposits_financial_operation_id_fkey" FOREIGN KEY ("financial_operation_id") REFERENCES "financial_operations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "withdrawals" ADD CONSTRAINT "withdrawals_financial_operation_id_fkey" FOREIGN KEY ("financial_operation_id") REFERENCES "financial_operations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
