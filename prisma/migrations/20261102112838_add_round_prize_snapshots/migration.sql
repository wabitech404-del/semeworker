/*
  Warnings:

  - You are about to drop the `prize_rank_patterns` table. If the table is not empty, all the data it contains will be lost.

*/
-- CreateEnum
CREATE TYPE "PrizeRankPattern" AS ENUM ('PATTERN_A', 'PATTERN_B');

-- DropForeignKey
ALTER TABLE "prize_rank_patterns" DROP CONSTRAINT "prize_rank_patterns_prize_rank_id_fkey";

-- AlterTable
ALTER TABLE "prize_ranks" ADD COLUMN     "patterns" "PrizeRankPattern"[];

-- DropTable
DROP TABLE "prize_rank_patterns";

-- CreateTable
CREATE TABLE "round_prize_ranks" (
    "id" UUID NOT NULL,
    "round_id" UUID NOT NULL,
    "source_prize_rank_id" UUID,
    "name" VARCHAR(80) NOT NULL,
    "rank_order" INTEGER NOT NULL,
    "allocation_pct" DECIMAL(5,2) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "round_prize_ranks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "round_prize_rank_patterns" (
    "id" UUID NOT NULL,
    "round_prize_rank_id" UUID NOT NULL,
    "pattern" "PrizePatternType" NOT NULL,

    CONSTRAINT "round_prize_rank_patterns_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "round_prize_ranks_round_id_idx" ON "round_prize_ranks"("round_id");

-- CreateIndex
CREATE UNIQUE INDEX "round_prize_ranks_round_id_rank_order_key" ON "round_prize_ranks"("round_id", "rank_order");

-- CreateIndex
CREATE UNIQUE INDEX "round_prize_ranks_round_id_name_key" ON "round_prize_ranks"("round_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "round_prize_rank_patterns_round_prize_rank_id_pattern_key" ON "round_prize_rank_patterns"("round_prize_rank_id", "pattern");

-- AddForeignKey
ALTER TABLE "round_prize_ranks" ADD CONSTRAINT "round_prize_ranks_round_id_fkey" FOREIGN KEY ("round_id") REFERENCES "game_rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "round_prize_rank_patterns" ADD CONSTRAINT "round_prize_rank_patterns_round_prize_rank_id_fkey" FOREIGN KEY ("round_prize_rank_id") REFERENCES "round_prize_ranks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
