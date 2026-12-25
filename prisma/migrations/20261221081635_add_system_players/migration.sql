-- AlterTable
ALTER TABLE "bingo_cards" ADD COLUMN     "funded_by_system" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "game_rounds" ADD COLUMN     "system_join_processed_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "is_system_player" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "system_player_configs" (
    "id" VARCHAR(20) NOT NULL DEFAULT 'global',
    "min_players_per_round" INTEGER NOT NULL DEFAULT 50,
    "max_players_per_round" INTEGER NOT NULL DEFAULT 150,
    "min_cards_per_player" INTEGER NOT NULL DEFAULT 1,
    "max_cards_per_player" INTEGER NOT NULL DEFAULT 3,
    "min_real_players_threshold" INTEGER NOT NULL DEFAULT 30,
    "join_check_delay_percent" INTEGER NOT NULL DEFAULT 60,
    "updated_by_admin_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "system_player_configs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "users_is_system_player_status_idx" ON "users"("is_system_player", "status");

-- AddForeignKey
ALTER TABLE "system_player_configs" ADD CONSTRAINT "system_player_configs_updated_by_admin_id_fkey" FOREIGN KEY ("updated_by_admin_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
