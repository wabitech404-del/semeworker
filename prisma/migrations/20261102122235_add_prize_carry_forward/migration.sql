-- CreateEnum
CREATE TYPE "CarryForwardStatus" AS ENUM ('PENDING', 'ASSIGNED', 'CONSUMED', 'CANCELLED');

-- CreateTable
CREATE TABLE "carry_forwards" (
    "id" UUID NOT NULL,
    "source_round_id" UUID NOT NULL,
    "target_round_id" UUID,
    "amount" DECIMAL(18,2) NOT NULL,
    "status" "CarryForwardStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assigned_at" TIMESTAMPTZ(3),
    "consumed_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),

    CONSTRAINT "carry_forwards_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "carry_forwards_source_round_id_key" ON "carry_forwards"("source_round_id");

-- CreateIndex
CREATE INDEX "carry_forwards_status_created_at_idx" ON "carry_forwards"("status", "created_at");

-- CreateIndex
CREATE INDEX "carry_forwards_target_round_id_status_idx" ON "carry_forwards"("target_round_id", "status");

-- AddForeignKey
ALTER TABLE "carry_forwards" ADD CONSTRAINT "carry_forwards_source_round_id_fkey" FOREIGN KEY ("source_round_id") REFERENCES "game_rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "carry_forwards" ADD CONSTRAINT "carry_forwards_target_round_id_fkey" FOREIGN KEY ("target_round_id") REFERENCES "game_rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
