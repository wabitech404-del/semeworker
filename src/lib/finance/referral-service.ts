import "server-only";

import {
  FinancialOperationType,
  Prisma,
  ReferralRewardBeneficiary,
  ReferralStatus,
  RewardWalletType,
  WalletType,
} from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { postWalletOperationInTransaction } from "./financial-posting";

type TransactionClient = Prisma.TransactionClient;

type RewardConfiguration = {
  enabled: boolean;
  amount: Prisma.Decimal;
  walletType: RewardWalletType;
};

function toWalletType(type: RewardWalletType): WalletType {
  return type === RewardWalletType.PLAY
    ? WalletType.PLAY
    : WalletType.MAIN;
}

/**
 * Called inside deposit approval, after the deposit status has been
 * changed to APPROVED.
 *
 * Only the player's first approved deposit can qualify a referral.
 */
export async function qualifyReferralForFirstApprovedDepositInTransaction(
  tx: TransactionClient,
  input: {
    referredUserId: string;
    depositAmount: Prisma.Decimal;
  },
): Promise<string | null> {
  const approvedDepositCount = await tx.deposit.count({
    where: {
      userId: input.referredUserId,
      status: "APPROVED",
    },
  });

  if (approvedDepositCount !== 1) {
    return null;
  }

  const referral = await tx.referral.findUnique({
    where: {
      referredUserId: input.referredUserId,
    },
    select: {
      id: true,
      status: true,
    },
  });

  if (!referral || referral.status !== ReferralStatus.PENDING) {
    return null;
  }

  const settings = await tx.referralSettings.findUnique({
    where: { id: "global" },
    select: {
      minQualifyingDeposit: true,
    },
  });

  const minimumDeposit =
    settings?.minQualifyingDeposit ?? new Prisma.Decimal("10");

  if (input.depositAmount.lt(minimumDeposit)) {
    await tx.referral.updateMany({
      where: {
        id: referral.id,
        status: ReferralStatus.PENDING,
      },
      data: {
        status: ReferralStatus.REJECTED,
      },
    });

    return null;
  }

  const qualified = await tx.referral.updateMany({
    where: {
      id: referral.id,
      status: ReferralStatus.PENDING,
    },
    data: {
      status: ReferralStatus.QUALIFIED,
      qualifiedAt: new Date(),
    },
  });

  return qualified.count === 1 ? referral.id : null;
}

async function processQualifiedReferralRewardsInTransaction(
  tx: TransactionClient,
  referralId: string,
  adminId: string | null,
): Promise<{ paidCount: number; deferred: boolean }> {
  const referral = await tx.referral.findUnique({
    where: { id: referralId },
    include: {
      referrer: {
        select: { id: true },
      },
      referredUser: {
        select: { id: true },
      },
      rewards: {
        select: {
          beneficiaryType: true,
        },
      },
    },
  });

  if (!referral) {
    throw new Error("Referral not found.");
  }

  if (
    referral.status !== ReferralStatus.QUALIFIED &&
    referral.status !== ReferralStatus.REWARDED
  ) {
    return { paidCount: 0, deferred: false };
  }

  const settings = await tx.referralSettings.findUnique({
    where: { id: "global" },
  });

  if (!settings?.isEnabled) {
    return { paidCount: 0, deferred: true };
  }

  const configurations: Array<{
    beneficiaryType: ReferralRewardBeneficiary;
    beneficiaryUserId: string;
    config: RewardConfiguration;
  }> = [
    {
      beneficiaryType: ReferralRewardBeneficiary.REFERRER,
      beneficiaryUserId: referral.referrer.id,
      config: {
        enabled: settings.referrerRewardEnabled,
        amount: settings.referrerRewardAmount,
        walletType: settings.referrerWalletType,
      },
    },
    {
      beneficiaryType: ReferralRewardBeneficiary.REFERRED_PLAYER,
      beneficiaryUserId: referral.referredUser.id,
      config: {
        enabled: settings.referredPlayerRewardEnabled,
        amount: settings.referredPlayerRewardAmount,
        walletType: settings.referredPlayerWalletType,
      },
    },
  ];

  const existingBeneficiaries = new Set(
    referral.rewards.map((reward) => reward.beneficiaryType),
  );

  let paidCount = 0;

  for (const item of configurations) {
    if (!item.config.enabled) {
      continue;
    }

    if (existingBeneficiaries.has(item.beneficiaryType)) {
      continue;
    }

    if (
      !item.config.amount.isFinite() ||
      item.config.amount.lte(0) ||
      item.config.amount.decimalPlaces() > 2
    ) {
      throw new Error(
        `Invalid ${item.beneficiaryType} referral reward configuration.`,
      );
    }

    const walletType = toWalletType(item.config.walletType);

    const wallet = await tx.wallet.findUnique({
      where: {
        userId_type: {
          userId: item.beneficiaryUserId,
          type: walletType,
        },
      },
      select: {
        id: true,
      },
    });

    if (!wallet) {
      throw new Error(
        `${walletType} wallet not found for referral beneficiary.`,
      );
    }

    const operation = await postWalletOperationInTransaction(tx, {
      type: FinancialOperationType.REFERRAL_REWARD,
      idempotencyKey: `referral:${referral.id}:${item.beneficiaryType}`,
      description:
        item.beneficiaryType === ReferralRewardBeneficiary.REFERRER
          ? "Referral reward for referring a new player"
          : "Welcome referral reward",
      reference: referral.id,
      walletId: wallet.id,
      direction: "CREDIT",
      amount: item.config.amount,
      counterAccount: "REFERRAL_EXPENSE",
    });

    await tx.referralReward.create({
      data: {
        referralId: referral.id,
        beneficiaryUserId: item.beneficiaryUserId,
        beneficiaryType: item.beneficiaryType,
        amount: item.config.amount,
        walletType: item.config.walletType,
        financialOperationId: operation.id,
      },
    });

    await tx.auditLog.create({
      data: {
        adminId,
        action: "REFERRAL_REWARD_PAID",
        entityType: "REFERRAL",
        entityId: referral.id,
        details: {
          beneficiaryType: item.beneficiaryType,
          beneficiaryUserId: item.beneficiaryUserId,
          amount: item.config.amount.toFixed(2),
          walletType: item.config.walletType,
          operationId: operation.id,
        },
      },
    });

    paidCount += 1;
  }

  const totalRewards = await tx.referralReward.count({
    where: { referralId: referral.id },
  });

  if (totalRewards > 0) {
    await tx.referral.update({
      where: { id: referral.id },
      data: {
        status: ReferralStatus.REWARDED,
        rewardedAt: new Date(),
      },
    });
  }

  return { paidCount, deferred: false };
}

/**
 * Process one qualified referral.
 *
 * Safe to call more than once. The operation idempotency key and
 * ReferralReward unique constraints prevent duplicate payouts.
 */
export async function processQualifiedReferralRewards(
  referralId: string,
  adminId: string | null = null,
) {
  return prisma.$transaction(
    async (tx) =>
      processQualifiedReferralRewardsInTransaction(
        tx,
        referralId,
        adminId,
      ),
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
}

/**
 * Call after the Owner enables the referral program.
 * Each referral is processed in its own transaction so one failure
 * does not prevent the remaining qualified referrals from being handled.
 */
export async function processAllQualifiedReferralRewards(
  adminId: string,
) {
  const referrals = await prisma.referral.findMany({
    where: {
      status: {
        in: [ReferralStatus.QUALIFIED, ReferralStatus.REWARDED],
      },
    },
    select: {
      id: true,
    },
    orderBy: {
      qualifiedAt: "asc",
    },
  });

  let processed = 0;
  let deferred = 0;
  let failed = 0;
  let rewardsPaid = 0;

  for (const referral of referrals) {
    try {
      const result = await processQualifiedReferralRewards(
        referral.id,
        adminId,
      );

      if (result.deferred) {
        deferred += 1;
      } else {
        processed += 1;
        rewardsPaid += result.paidCount;
      }
    } catch (error) {
      failed += 1;
      console.error(
        `Failed to process referral rewards for ${referral.id}:`,
        error,
      );
    }
  }

  return {
    total: referrals.length,
    processed,
    deferred,
    failed,
    rewardsPaid,
  };
}