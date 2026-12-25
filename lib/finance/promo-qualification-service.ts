
import "server-only";

import {
  FinancialOperationType,
  PromoRedemptionStatus,
  PromoRewardBasis,
  PromoRewardType,
  Prisma,
  RewardWalletType,
  WalletStatus,
  WalletType,
} from "@/generated/prisma/client";

import { postWalletOperationInTransaction } from "./financial-posting";

type QualifyPromoInput = {
  userId: string;
  basis: PromoRewardBasis;
  qualifyingOperationId: string;
  qualifyingAmount: Prisma.Decimal;
  isFirstApprovedDeposit?: boolean;
};

export async function qualifyPromoInTransaction(
  tx: Prisma.TransactionClient,
  input: QualifyPromoInput,
) {
  if (
    input.basis === PromoRewardBasis.FIRST_APPROVED_DEPOSIT &&
    input.isFirstApprovedDeposit !== true
  ) {
    return { status: "NOT_FIRST_DEPOSIT" as const };
  }

  const now = new Date();

  // The oldest eligible pending redemption gets this operation.
  // qualifyingOperationId is unique, so one operation can qualify
  // no more than one promo redemption.
  const redemption = await tx.promoRedemption.findFirst({
    where: {
      userId: input.userId,
      status: PromoRedemptionStatus.PENDING,
      qualifyingOperationId: null,
      promoCode: {
        rewardBasis: input.basis,
        isActive: true,
      },
    },
    orderBy: [
      { redeemedAt: "asc" },
      { id: "asc" },
    ],
    include: {
      promoCode: true,
    },
  });

  if (!redemption) {
    return { status: "NO_ELIGIBLE_REDEMPTION" as const };
  }

  const promo = redemption.promoCode;

  if (
    (promo.startsAt && promo.startsAt > now) ||
    (promo.expiresAt && promo.expiresAt <= now)
  ) {
    return { status: "PROMO_NOT_CURRENTLY_VALID" as const };
  }

  if (
    promo.minQualifyingAmount &&
    input.qualifyingAmount.lt(promo.minQualifyingAmount)
  ) {
    return { status: "BELOW_MINIMUM" as const };
  }

  let rewardAmount: Prisma.Decimal;

  if (promo.rewardType === PromoRewardType.FIXED_AMOUNT) {
    rewardAmount = new Prisma.Decimal(promo.rewardValue);
  } else {
    rewardAmount = input.qualifyingAmount
      .mul(promo.rewardValue)
      .div(100)
      .toDecimalPlaces(2);
  }

  if (
    !rewardAmount.isFinite() ||
    rewardAmount.lte(0) ||
    rewardAmount.decimalPlaces() > 2
  ) {
    throw new Error("The promo reward amount is invalid.");
  }

  const walletType =
    promo.walletType === RewardWalletType.PLAY
      ? WalletType.PLAY
      : WalletType.MAIN;

  const wallet = await tx.wallet.findUnique({
    where: {
      userId_type: {
        userId: input.userId,
        type: walletType,
      },
    },
  });

  if (
    !wallet ||
    wallet.status !== WalletStatus.ACTIVE ||
    wallet.currency !== "ETB"
  ) {
    throw new Error(
      `The player's ${walletType} wallet is unavailable for the promo reward.`,
    );
  }

  const operation = await postWalletOperationInTransaction(tx, {
    type: FinancialOperationType.PROMO_REWARD,
    idempotencyKey: `promo:${redemption.id}`,
    description: `Promo code ${promo.code} reward`,
    reference: redemption.id,
    walletId: wallet.id,
    direction: "CREDIT",
    amount: rewardAmount,
    counterAccount: "PROMO_EXPENSE",
  });

  const updated = await tx.promoRedemption.updateMany({
    where: {
      id: redemption.id,
      status: PromoRedemptionStatus.PENDING,
      qualifyingOperationId: null,
      operationId: null,
    },
    data: {
      status: PromoRedemptionStatus.REWARDED,
      qualifyingOperationId: input.qualifyingOperationId,
      operationId: operation.id,
      rewardAmount,
      walletType: promo.walletType,
    },
  });

  if (updated.count !== 1) {
    // Throwing rolls back the wallet credit and financial operation too.
    throw new Error(
      "Promo redemption changed while its reward was being processed.",
    );
  }

  await tx.auditLog.create({
    data: {
      action: "PROMO_REWARD_CREDITED",
      entityType: "PROMO_REDEMPTION",
      entityId: redemption.id,
      severity: "INFO",
      details: {
        userId: input.userId,
        promoCode: promo.code,
        basis: input.basis,
        qualifyingOperationId: input.qualifyingOperationId,
        financialOperationId: operation.id,
        rewardAmount: rewardAmount.toFixed(2),
        walletType: promo.walletType,
      },
    },
  });

  return {
    status: "REWARDED" as const,
    redemptionId: redemption.id,
    operationId: operation.id,
    rewardAmount: rewardAmount.toFixed(2),
    walletType: promo.walletType,
  };
}
