-- CreateEnum
CREATE TYPE "LeaderboardRewardStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'CANCELLED');

-- AlterEnum
ALTER TYPE "FinancialOperationType" ADD VALUE 'LEADERBOARD_REWARD';

-- CreateTable
CREATE TABLE "leaderboard_reward_configs" (
    "id" UUID NOT NULL,
    "period_type" VARCHAR(20) NOT NULL,
    "rank" INTEGER NOT NULL,
    "reward_amount" DECIMAL(18,2) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "updated_by_admin_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "leaderboard_reward_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leaderboard_reward_payouts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "period_type" VARCHAR(20) NOT NULL,
    "period_start" DATE NOT NULL,
    "period_end" DATE NOT NULL,
    "rank" INTEGER NOT NULL,
    "reward_amount" DECIMAL(18,2) NOT NULL,
    "status" "LeaderboardRewardStatus" NOT NULL DEFAULT 'PENDING',
    "financial_operation_id" UUID,
    "paid_at" TIMESTAMPTZ(3),
    "failure_reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "leaderboard_reward_payouts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "leaderboard_reward_configs_period_type_is_active_idx" ON "leaderboard_reward_configs"("period_type", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "leaderboard_reward_configs_period_type_rank_key" ON "leaderboard_reward_configs"("period_type", "rank");

-- CreateIndex
CREATE UNIQUE INDEX "leaderboard_reward_payouts_financial_operation_id_key" ON "leaderboard_reward_payouts"("financial_operation_id");

-- CreateIndex
CREATE INDEX "leaderboard_reward_payouts_period_type_period_start_rank_idx" ON "leaderboard_reward_payouts"("period_type", "period_start", "rank");

-- CreateIndex
CREATE INDEX "leaderboard_reward_payouts_status_created_at_idx" ON "leaderboard_reward_payouts"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "leaderboard_reward_payouts_user_id_period_type_period_start_key" ON "leaderboard_reward_payouts"("user_id", "period_type", "period_start");

-- AddForeignKey
ALTER TABLE "leaderboard_reward_configs" ADD CONSTRAINT "leaderboard_reward_configs_updated_by_admin_id_fkey" FOREIGN KEY ("updated_by_admin_id") REFERENCES "admin_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leaderboard_reward_payouts" ADD CONSTRAINT "leaderboard_reward_payouts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leaderboard_reward_payouts" ADD CONSTRAINT "leaderboard_reward_payouts_financial_operation_id_fkey" FOREIGN KEY ("financial_operation_id") REFERENCES "financial_operations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
