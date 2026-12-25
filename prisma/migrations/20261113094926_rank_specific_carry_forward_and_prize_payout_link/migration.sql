/*
  Warnings:

  - A unique constraint covering the columns `[source_round_id,source_round_prize_rank_id]` on the table `carry_forwards` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[financial_operation_id]` on the table `prize_results` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `source_rank_name` to the `carry_forwards` table without a default value. This is not possible if the table is not empty.
  - Added the required column `source_round_prize_rank_id` to the `carry_forwards` table without a default value. This is not possible if the table is not empty.
  - Added the required column `max_cards_per_round` to the `game_config_versions` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "carry_forwards_source_round_id_key";

-- AlterTable
ALTER TABLE "carry_forwards" ADD COLUMN     "source_rank_name" VARCHAR(80) NOT NULL,
ADD COLUMN     "source_round_prize_rank_id" UUID NOT NULL,
ADD COLUMN     "target_round_prize_rank_id" UUID;

-- AlterTable
ALTER TABLE "game_config_versions" ADD COLUMN     "max_cards_per_round" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "prize_results" ADD COLUMN     "financial_operation_id" UUID;

-- AlterTable
ALTER TABLE "round_prize_ranks" ADD COLUMN     "carry_forward_amount" DECIMAL(18,2) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "AdminEmailOtp" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminEmailOtp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AdminEmailOtp_email_key" ON "AdminEmailOtp"("email");

-- CreateIndex
CREATE INDEX "carry_forwards_target_round_prize_rank_id_idx" ON "carry_forwards"("target_round_prize_rank_id");

-- CreateIndex
CREATE UNIQUE INDEX "carry_forwards_source_round_id_source_round_prize_rank_id_key" ON "carry_forwards"("source_round_id", "source_round_prize_rank_id");

-- CreateIndex
CREATE UNIQUE INDEX "prize_results_financial_operation_id_key" ON "prize_results"("financial_operation_id");

-- AddForeignKey
ALTER TABLE "carry_forwards" ADD CONSTRAINT "carry_forwards_source_round_prize_rank_id_fkey" FOREIGN KEY ("source_round_prize_rank_id") REFERENCES "round_prize_ranks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "carry_forwards" ADD CONSTRAINT "carry_forwards_target_round_prize_rank_id_fkey" FOREIGN KEY ("target_round_prize_rank_id") REFERENCES "round_prize_ranks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prize_results" ADD CONSTRAINT "prize_results_financial_operation_id_fkey" FOREIGN KEY ("financial_operation_id") REFERENCES "financial_operations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
