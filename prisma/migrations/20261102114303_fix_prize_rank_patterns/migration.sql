/*
  Warnings:

  - You are about to drop the column `patterns` on the `prize_ranks` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "prize_ranks" DROP COLUMN "patterns";

-- DropEnum
DROP TYPE "PrizeRankPattern";

-- CreateTable
CREATE TABLE "prize_rank_patterns" (
    "id" UUID NOT NULL,
    "prize_rank_id" UUID NOT NULL,
    "pattern" "PrizePatternType" NOT NULL,

    CONSTRAINT "prize_rank_patterns_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "prize_rank_patterns_prize_rank_id_idx" ON "prize_rank_patterns"("prize_rank_id");

-- CreateIndex
CREATE UNIQUE INDEX "prize_rank_patterns_prize_rank_id_pattern_key" ON "prize_rank_patterns"("prize_rank_id", "pattern");

-- AddForeignKey
ALTER TABLE "prize_rank_patterns" ADD CONSTRAINT "prize_rank_patterns_prize_rank_id_fkey" FOREIGN KEY ("prize_rank_id") REFERENCES "prize_ranks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
