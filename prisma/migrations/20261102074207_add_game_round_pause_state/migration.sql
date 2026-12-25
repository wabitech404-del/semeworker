-- AlterTable
ALTER TABLE "game_rounds" ADD COLUMN     "paused_at" TIMESTAMPTZ(3),
ADD COLUMN     "paused_from_status" "RoundStatus",
ADD COLUMN     "paused_remaining_ms" INTEGER;
