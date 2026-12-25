/*
  Warnings:

  - A unique constraint covering the columns `[round_id,card_number]` on the table `bingo_cards` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "bingo_cards_round_id_user_id_card_number_key";

-- CreateIndex
CREATE UNIQUE INDEX "bingo_cards_round_id_card_number_key" ON "bingo_cards"("round_id", "card_number");
