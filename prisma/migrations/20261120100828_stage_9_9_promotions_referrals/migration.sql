/*
  Warnings:

  - A unique constraint covering the columns `[qualifying_operation_id]` on the table `promo_redemptions` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[referral_code]` on the table `users` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "PromoRewardBasis" AS ENUM ('FIRST_APPROVED_DEPOSIT', 'CARD_PURCHASE');

-- CreateEnum
CREATE TYPE "PromoRedemptionStatus" AS ENUM ('PENDING', 'REWARDED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ReferralRewardBeneficiary" AS ENUM ('REFERRER', 'REFERRED_PLAYER');

-- AlterTable
ALTER TABLE "promo_codes" ADD COLUMN     "min_qualifying_amount" DECIMAL(18,2),
ADD COLUMN     "reward_basis" "PromoRewardBasis" NOT NULL DEFAULT 'FIRST_APPROVED_DEPOSIT';

-- AlterTable
ALTER TABLE "promo_redemptions" ADD COLUMN     "qualifying_operation_id" UUID,
ADD COLUMN     "reward_amount" DECIMAL(18,2),
ADD COLUMN     "status" "PromoRedemptionStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "wallet_type" "RewardWalletType";

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "referral_code" VARCHAR(40);

-- CreateTable
CREATE TABLE "referral_settings" (
    "id" VARCHAR(20) NOT NULL DEFAULT 'global',
    "is_enabled" BOOLEAN NOT NULL DEFAULT false,
    "referrer_reward_enabled" BOOLEAN NOT NULL DEFAULT false,
    "referrer_reward_amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "referrer_wallet_type" "RewardWalletType" NOT NULL DEFAULT 'PLAY',
    "referred_player_reward_enabled" BOOLEAN NOT NULL DEFAULT false,
    "referred_player_reward_amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "referred_player_wallet_type" "RewardWalletType" NOT NULL DEFAULT 'PLAY',
    "min_qualifying_deposit" DECIMAL(18,2) NOT NULL DEFAULT 10,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "referral_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "referral_rewards" (
    "id" UUID NOT NULL,
    "referral_id" UUID NOT NULL,
    "beneficiary_user_id" UUID NOT NULL,
    "beneficiary_type" "ReferralRewardBeneficiary" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "wallet_type" "RewardWalletType" NOT NULL,
    "financial_operation_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paid_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "referral_rewards_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "referral_rewards_financial_operation_id_key" ON "referral_rewards"("financial_operation_id");

-- CreateIndex
CREATE INDEX "referral_rewards_beneficiary_user_id_created_at_idx" ON "referral_rewards"("beneficiary_user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "referral_rewards_referral_id_beneficiary_type_key" ON "referral_rewards"("referral_id", "beneficiary_type");

-- CreateIndex
CREATE UNIQUE INDEX "promo_redemptions_qualifying_operation_id_key" ON "promo_redemptions"("qualifying_operation_id");

-- CreateIndex
CREATE INDEX "promo_redemptions_status_redeemed_at_idx" ON "promo_redemptions"("status", "redeemed_at");

-- CreateIndex
CREATE UNIQUE INDEX "users_referral_code_key" ON "users"("referral_code");

-- AddForeignKey
ALTER TABLE "promo_redemptions" ADD CONSTRAINT "promo_redemptions_operation_id_fkey" FOREIGN KEY ("operation_id") REFERENCES "financial_operations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promo_redemptions" ADD CONSTRAINT "promo_redemptions_qualifying_operation_id_fkey" FOREIGN KEY ("qualifying_operation_id") REFERENCES "financial_operations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_rewards" ADD CONSTRAINT "referral_rewards_referral_id_fkey" FOREIGN KEY ("referral_id") REFERENCES "referrals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_rewards" ADD CONSTRAINT "referral_rewards_beneficiary_user_id_fkey" FOREIGN KEY ("beneficiary_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_rewards" ADD CONSTRAINT "referral_rewards_financial_operation_id_fkey" FOREIGN KEY ("financial_operation_id") REFERENCES "financial_operations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
