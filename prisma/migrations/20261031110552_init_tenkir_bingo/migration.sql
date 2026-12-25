-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'RESTRICTED', 'SUSPENDED', 'CLOSED');

-- CreateEnum
CREATE TYPE "WalletType" AS ENUM ('PLAY', 'MAIN');

-- CreateEnum
CREATE TYPE "WalletStatus" AS ENUM ('ACTIVE', 'FROZEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "LedgerAccountType" AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE');

-- CreateEnum
CREATE TYPE "LedgerEntrySide" AS ENUM ('DEBIT', 'CREDIT');

-- CreateEnum
CREATE TYPE "FinancialOperationType" AS ENUM ('DEPOSIT', 'WITHDRAWAL', 'CARD_PURCHASE', 'PRIZE_PAYOUT', 'REFERRAL_REWARD', 'PROMO_REWARD', 'WELCOME_BONUS', 'ADMIN_ADJUSTMENT', 'WITHDRAWAL_RELEASE', 'CARRY_FORWARD', 'REVERSAL');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('TELEBIRR', 'CBE');

-- CreateEnum
CREATE TYPE "DepositStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "WithdrawalStatus" AS ENUM ('PENDING', 'PROCESSING', 'PAID', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RoundStatus" AS ENUM ('SCHEDULED', 'SALES_OPEN', 'DRAWING', 'PAUSED', 'SETTLING', 'COMPLETED', 'CANCELLED', 'INTEGRITY_HOLD');

-- CreateEnum
CREATE TYPE "CardStatus" AS ENUM ('ACTIVE', 'WINNER', 'VOIDED');

-- CreateEnum
CREATE TYPE "DrawStatus" AS ENUM ('CONFIRMED', 'VOIDED');

-- CreateEnum
CREATE TYPE "PrizePatternType" AS ENUM ('HORIZONTAL_LINE', 'VERTICAL_LINE', 'DIAGONAL', 'FOUR_CORNERS');

-- CreateEnum
CREATE TYPE "PrizeRankStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "PromoRewardType" AS ENUM ('FIXED_AMOUNT', 'PERCENTAGE');

-- CreateEnum
CREATE TYPE "RewardWalletType" AS ENUM ('PLAY', 'MAIN');

-- CreateEnum
CREATE TYPE "ReferralStatus" AS ENUM ('PENDING', 'QUALIFIED', 'REWARDED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AuditSeverity" AS ENUM ('INFO', 'WARNING', 'CRITICAL');

-- CreateEnum
CREATE TYPE "AdminRole" AS ENUM ('OWNER', 'FINANCE_ADMIN', 'GAME_MANAGER', 'SUPPORT_AGENT');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "telegram_user_id" TEXT NOT NULL,
    "telegram_username" VARCHAR(64),
    "first_name" VARCHAR(100),
    "last_name" VARCHAR(100),
    "phone_number" VARCHAR(30),
    "preferred_language" VARCHAR(5) NOT NULL DEFAULT 'en',
    "theme" VARCHAR(10) NOT NULL DEFAULT 'dark',
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "referred_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallets" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "WalletType" NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'ETB',
    "balance" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "reserved_amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "status" "WalletStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "wallets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallet_transactions" (
    "id" UUID NOT NULL,
    "wallet_id" UUID NOT NULL,
    "operation_id" UUID NOT NULL,
    "type" "FinancialOperationType" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "balance_before" DECIMAL(18,2) NOT NULL,
    "balance_after" DECIMAL(18,2) NOT NULL,
    "description" VARCHAR(255) NOT NULL,
    "reference" VARCHAR(120),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wallet_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "financial_operations" (
    "id" UUID NOT NULL,
    "type" "FinancialOperationType" NOT NULL,
    "idempotency_key" VARCHAR(160) NOT NULL,
    "reference" VARCHAR(120),
    "description" VARCHAR(255),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "financial_operations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_accounts" (
    "id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "type" "LedgerAccountType" NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'ETB',
    "is_system" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_entries" (
    "id" UUID NOT NULL,
    "operation_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "side" "LedgerEntrySide" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'ETB',
    "memo" VARCHAR(255),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deposits" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "transaction_ref" VARCHAR(120) NOT NULL,
    "receipt_path" VARCHAR(500),
    "status" "DepositStatus" NOT NULL DEFAULT 'PENDING',
    "rejection_reason" VARCHAR(500),
    "reviewed_by_admin_id" UUID,
    "financial_operation_id" UUID,
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMPTZ(3),

    CONSTRAINT "deposits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "withdrawals" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "destination" VARCHAR(160) NOT NULL,
    "status" "WithdrawalStatus" NOT NULL DEFAULT 'PENDING',
    "rejection_reason" VARCHAR(500),
    "reviewed_by_admin_id" UUID,
    "financial_operation_id" UUID,
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(3),

    CONSTRAINT "withdrawals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "game_config_versions" (
    "id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "card_price" DECIMAL(18,2) NOT NULL,
    "max_cards_per_player" INTEGER NOT NULL,
    "sales_duration_seconds" INTEGER NOT NULL,
    "draw_interval_ms" INTEGER NOT NULL,
    "max_draw_count" INTEGER NOT NULL,
    "break_duration_seconds" INTEGER NOT NULL,
    "prize_pool_percent" DECIMAL(5,2) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_admin_id" UUID,

    CONSTRAINT "game_config_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "game_rounds" (
    "id" UUID NOT NULL,
    "round_number" BIGINT NOT NULL,
    "status" "RoundStatus" NOT NULL DEFAULT 'SCHEDULED',
    "config_version_id" UUID NOT NULL,
    "sales_opens_at" TIMESTAMPTZ(3),
    "sales_closes_at" TIMESTAMPTZ(3),
    "draw_started_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),
    "last_confirmed_draw" INTEGER NOT NULL DEFAULT 0,
    "integrity_hash" VARCHAR(128),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "game_rounds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bingo_cards" (
    "id" UUID NOT NULL,
    "round_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "card_number" INTEGER NOT NULL,
    "numbers" JSONB NOT NULL,
    "generation_seed" VARCHAR(128),
    "status" "CardStatus" NOT NULL DEFAULT 'ACTIVE',
    "purchase_price" DECIMAL(18,2) NOT NULL,
    "purchased_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bingo_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "card_funding" (
    "id" UUID NOT NULL,
    "card_id" UUID NOT NULL,
    "wallet_type" "WalletType" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "card_funding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "drawn_numbers" (
    "id" UUID NOT NULL,
    "round_id" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "number" INTEGER NOT NULL,
    "letter" VARCHAR(1) NOT NULL,
    "status" "DrawStatus" NOT NULL DEFAULT 'CONFIRMED',
    "drawn_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "drawn_numbers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prize_ranks" (
    "id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "rank_order" INTEGER NOT NULL,
    "allocation_pct" DECIMAL(5,2) NOT NULL,
    "status" "PrizeRankStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prize_ranks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prize_rank_patterns" (
    "id" UUID NOT NULL,
    "prize_rank_id" UUID NOT NULL,
    "pattern" "PrizePatternType" NOT NULL,

    CONSTRAINT "prize_rank_patterns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prize_results" (
    "id" UUID NOT NULL,
    "round_id" UUID NOT NULL,
    "card_id" UUID NOT NULL,
    "prize_rank_id" UUID NOT NULL,
    "matched_pattern" "PrizePatternType" NOT NULL,
    "prize_amount" DECIMAL(18,2) NOT NULL,
    "paid_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prize_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promo_codes" (
    "id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "reward_type" "PromoRewardType" NOT NULL,
    "reward_value" DECIMAL(18,2) NOT NULL,
    "wallet_type" "RewardWalletType" NOT NULL DEFAULT 'PLAY',
    "max_redemptions" INTEGER,
    "per_user_limit" INTEGER NOT NULL DEFAULT 1,
    "redeemed_count" INTEGER NOT NULL DEFAULT 0,
    "starts_at" TIMESTAMPTZ(3),
    "expires_at" TIMESTAMPTZ(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "promo_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promo_redemptions" (
    "id" UUID NOT NULL,
    "promo_code_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "operation_id" UUID,
    "redeemed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "promo_redemptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "referrals" (
    "id" UUID NOT NULL,
    "referrer_id" UUID NOT NULL,
    "referred_user_id" UUID NOT NULL,
    "referralCode" VARCHAR(40) NOT NULL,
    "status" "ReferralStatus" NOT NULL DEFAULT 'PENDING',
    "qualified_at" TIMESTAMPTZ(3),
    "rewarded_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "referrals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "role" "AdminRole" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "two_factor_enabled" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "admin_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "admin_id" UUID,
    "action" VARCHAR(120) NOT NULL,
    "entity_type" VARCHAR(80) NOT NULL,
    "entity_id" VARCHAR(80),
    "severity" "AuditSeverity" NOT NULL DEFAULT 'INFO',
    "details" JSONB,
    "ip_address" VARCHAR(64),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "body" VARCHAR(1000) NOT NULL,
    "type" VARCHAR(60) NOT NULL,
    "read_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leaderboard_entries" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "period_type" VARCHAR(20) NOT NULL,
    "period_start" DATE NOT NULL,
    "total_prize_amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "winning_card_count" INTEGER NOT NULL DEFAULT 0,
    "calculated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leaderboard_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_telegram_user_id_key" ON "users"("telegram_user_id");

-- CreateIndex
CREATE INDEX "users_status_created_at_idx" ON "users"("status", "created_at");

-- CreateIndex
CREATE INDEX "users_referred_by_id_idx" ON "users"("referred_by_id");

-- CreateIndex
CREATE INDEX "wallets_user_id_status_idx" ON "wallets"("user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "wallets_user_id_type_key" ON "wallets"("user_id", "type");

-- CreateIndex
CREATE INDEX "wallet_transactions_wallet_id_created_at_idx" ON "wallet_transactions"("wallet_id", "created_at");

-- CreateIndex
CREATE INDEX "wallet_transactions_operation_id_idx" ON "wallet_transactions"("operation_id");

-- CreateIndex
CREATE UNIQUE INDEX "financial_operations_idempotency_key_key" ON "financial_operations"("idempotency_key");

-- CreateIndex
CREATE INDEX "financial_operations_type_created_at_idx" ON "financial_operations"("type", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_accounts_code_key" ON "ledger_accounts"("code");

-- CreateIndex
CREATE INDEX "ledger_entries_operation_id_idx" ON "ledger_entries"("operation_id");

-- CreateIndex
CREATE INDEX "ledger_entries_account_id_created_at_idx" ON "ledger_entries"("account_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "deposits_financial_operation_id_key" ON "deposits"("financial_operation_id");

-- CreateIndex
CREATE INDEX "deposits_status_submitted_at_idx" ON "deposits"("status", "submitted_at");

-- CreateIndex
CREATE INDEX "deposits_user_id_submitted_at_idx" ON "deposits"("user_id", "submitted_at");

-- CreateIndex
CREATE UNIQUE INDEX "deposits_method_transaction_ref_key" ON "deposits"("method", "transaction_ref");

-- CreateIndex
CREATE UNIQUE INDEX "withdrawals_financial_operation_id_key" ON "withdrawals"("financial_operation_id");

-- CreateIndex
CREATE INDEX "withdrawals_status_requested_at_idx" ON "withdrawals"("status", "requested_at");

-- CreateIndex
CREATE INDEX "withdrawals_user_id_requested_at_idx" ON "withdrawals"("user_id", "requested_at");

-- CreateIndex
CREATE UNIQUE INDEX "game_config_versions_version_key" ON "game_config_versions"("version");

-- CreateIndex
CREATE UNIQUE INDEX "game_rounds_round_number_key" ON "game_rounds"("round_number");

-- CreateIndex
CREATE INDEX "game_rounds_status_created_at_idx" ON "game_rounds"("status", "created_at");

-- CreateIndex
CREATE INDEX "bingo_cards_round_id_user_id_idx" ON "bingo_cards"("round_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "bingo_cards_round_id_user_id_card_number_key" ON "bingo_cards"("round_id", "user_id", "card_number");

-- CreateIndex
CREATE INDEX "card_funding_card_id_idx" ON "card_funding"("card_id");

-- CreateIndex
CREATE UNIQUE INDEX "drawn_numbers_round_id_sequence_key" ON "drawn_numbers"("round_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "drawn_numbers_round_id_number_key" ON "drawn_numbers"("round_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "prize_ranks_name_key" ON "prize_ranks"("name");

-- CreateIndex
CREATE UNIQUE INDEX "prize_ranks_rank_order_key" ON "prize_ranks"("rank_order");

-- CreateIndex
CREATE UNIQUE INDEX "prize_rank_patterns_prize_rank_id_pattern_key" ON "prize_rank_patterns"("prize_rank_id", "pattern");

-- CreateIndex
CREATE INDEX "prize_results_round_id_prize_rank_id_idx" ON "prize_results"("round_id", "prize_rank_id");

-- CreateIndex
CREATE UNIQUE INDEX "prize_results_round_id_card_id_prize_rank_id_key" ON "prize_results"("round_id", "card_id", "prize_rank_id");

-- CreateIndex
CREATE UNIQUE INDEX "promo_codes_code_key" ON "promo_codes"("code");

-- CreateIndex
CREATE INDEX "promo_codes_is_active_expires_at_idx" ON "promo_codes"("is_active", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "promo_redemptions_operation_id_key" ON "promo_redemptions"("operation_id");

-- CreateIndex
CREATE INDEX "promo_redemptions_user_id_promo_code_id_idx" ON "promo_redemptions"("user_id", "promo_code_id");

-- CreateIndex
CREATE UNIQUE INDEX "referrals_referred_user_id_key" ON "referrals"("referred_user_id");

-- CreateIndex
CREATE INDEX "referrals_referrer_id_status_idx" ON "referrals"("referrer_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "admin_users_email_key" ON "admin_users"("email");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_admin_id_created_at_idx" ON "audit_logs"("admin_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "leaderboard_entries_period_type_period_start_total_prize_am_idx" ON "leaderboard_entries"("period_type", "period_start", "total_prize_amount");

-- CreateIndex
CREATE UNIQUE INDEX "leaderboard_entries_user_id_period_type_period_start_key" ON "leaderboard_entries"("user_id", "period_type", "period_start");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_referred_by_id_fkey" FOREIGN KEY ("referred_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_transactions" ADD CONSTRAINT "wallet_transactions_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_transactions" ADD CONSTRAINT "wallet_transactions_operation_id_fkey" FOREIGN KEY ("operation_id") REFERENCES "financial_operations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_operation_id_fkey" FOREIGN KEY ("operation_id") REFERENCES "financial_operations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposits" ADD CONSTRAINT "deposits_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "withdrawals" ADD CONSTRAINT "withdrawals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_rounds" ADD CONSTRAINT "game_rounds_config_version_id_fkey" FOREIGN KEY ("config_version_id") REFERENCES "game_config_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bingo_cards" ADD CONSTRAINT "bingo_cards_round_id_fkey" FOREIGN KEY ("round_id") REFERENCES "game_rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bingo_cards" ADD CONSTRAINT "bingo_cards_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "card_funding" ADD CONSTRAINT "card_funding_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "bingo_cards"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drawn_numbers" ADD CONSTRAINT "drawn_numbers_round_id_fkey" FOREIGN KEY ("round_id") REFERENCES "game_rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prize_rank_patterns" ADD CONSTRAINT "prize_rank_patterns_prize_rank_id_fkey" FOREIGN KEY ("prize_rank_id") REFERENCES "prize_ranks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prize_results" ADD CONSTRAINT "prize_results_round_id_fkey" FOREIGN KEY ("round_id") REFERENCES "game_rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prize_results" ADD CONSTRAINT "prize_results_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "bingo_cards"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prize_results" ADD CONSTRAINT "prize_results_prize_rank_id_fkey" FOREIGN KEY ("prize_rank_id") REFERENCES "prize_ranks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promo_redemptions" ADD CONSTRAINT "promo_redemptions_promo_code_id_fkey" FOREIGN KEY ("promo_code_id") REFERENCES "promo_codes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promo_redemptions" ADD CONSTRAINT "promo_redemptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referrer_id_fkey" FOREIGN KEY ("referrer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referred_user_id_fkey" FOREIGN KEY ("referred_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leaderboard_entries" ADD CONSTRAINT "leaderboard_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
