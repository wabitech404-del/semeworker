import "server-only";

import {
  FinancialOperationType,
  LedgerEntrySide,
  LeaderboardRewardStatus,
  Prisma,
  WalletType,
} from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { postWalletOperation } from "@/lib/finance/wallet-posting";
import {
  calculateLeaderboard,
  getLeaderboardPeriodStart,
  lockLeaderboardPeriod,
  type LeaderboardPeriod,
} from "@/lib/game/leaderboard-service";

type PrepareInput = {
  period: LeaderboardPeriod;
  adminId: string;
  now?: Date;
};

type ProcessInput = PrepareInput;

function getPeriodEnd(period: LeaderboardPeriod, periodStart: Date) {
  const end = new Date(periodStart);

  switch (period) {
    case "TODAY":
      end.setUTCDate(end.getUTCDate() + 1);
      break;
    case "WEEK":
      end.setUTCDate(end.getUTCDate() + 7);
      break;
    case "MONTH":
      end.setUTCMonth(end.getUTCMonth() + 1);
      break;
    case "ALL_TIME":
      return new Date(periodStart);
  }

  end.setTime(end.getTime() - 1);
  return end;
}

function calculateCompetitionRanks(
  entries: {
    userId: string;
    totalPrizeAmount: Prisma.Decimal;
    winningCardCount: number;
  }[],
) {
  const sorted = [...entries].sort((a, b) => {
    const amountComparison = b.totalPrizeAmount.comparedTo(
      a.totalPrizeAmount,
    );

    if (amountComparison !== 0) return amountComparison;

    const cardComparison = b.winningCardCount - a.winningCardCount;

    if (cardComparison !== 0) return cardComparison;

    return a.userId.localeCompare(b.userId);
  });

  let previousAmount: Prisma.Decimal | null = null;
  let previousCardCount: number | null = null;
  let previousRank = 0;

  return sorted.map((entry, index) => {
    const tied =
      previousAmount !== null &&
      previousAmount.equals(entry.totalPrizeAmount) &&
      previousCardCount === entry.winningCardCount;

    const rank = tied ? previousRank : index + 1;

    previousAmount = entry.totalPrizeAmount;
    previousCardCount = entry.winningCardCount;
    previousRank = rank;

    return {
      ...entry,
      rank,
    };
  });
}

/**
 * Creates immutable payout records from the saved leaderboard snapshot.
 *
 * The period advisory lock is shared with leaderboard calculation, so
 * calculation cannot overwrite the standings while payout records are
 * being created.
 */
export async function prepareLeaderboardRewardPayouts({
  period,
  adminId,
  now = new Date(),
}: PrepareInput) {
  const periodStart = getLeaderboardPeriodStart(period, now);
  const periodEnd = getPeriodEnd(period, periodStart);

  // Refresh the standings before creating the payout snapshot.
  await calculateLeaderboard({ period, now });

  return prisma.$transaction(
    async (tx) => {
      await lockLeaderboardPeriod(tx, period, periodStart);

      const existingPayoutCount =
        await tx.leaderboardRewardPayout.count({
          where: {
            periodType: period,
            periodStart,
          },
        });

      // Existing payout records mean the period has already been snapshotted.
      if (existingPayoutCount > 0) {
        return {
          created: 0,
          alreadyPrepared: true,
          periodStart,
          periodEnd,
        };
      }

      const [entries, configs] = await Promise.all([
        tx.leaderboardEntry.findMany({
          where: {
            periodType: period,
            periodStart,
          },
          select: {
            userId: true,
            totalPrizeAmount: true,
            winningCardCount: true,
          },
        }),
        tx.leaderboardRewardConfig.findMany({
          where: {
            periodType: period,
            isActive: true,
          },
          orderBy: {
            rank: "asc",
          },
        }),
      ]);

      if (!entries.length || !configs.length) {
        return {
          created: 0,
          alreadyPrepared: false,
          periodStart,
          periodEnd,
        };
      }

      const rankedEntries = calculateCompetitionRanks(entries);
      const rewardByRank = new Map(
        configs.map((config) => [
          config.rank,
          config.rewardAmount,
        ]),
      );

      const payoutRows = rankedEntries.flatMap((entry) => {
        const rewardAmount = rewardByRank.get(entry.rank);

        if (!rewardAmount || rewardAmount.lte(0)) {
          return [];
        }

        return [
          {
            userId: entry.userId,
            periodType: period,
            periodStart,
            periodEnd,
            rank: entry.rank,
            rewardAmount,
            status: LeaderboardRewardStatus.PENDING,
          },
        ];
      });

      if (!payoutRows.length) {
        return {
          created: 0,
          alreadyPrepared: false,
          periodStart,
          periodEnd,
        };
      }

      await tx.leaderboardRewardPayout.createMany({
        data: payoutRows,
      });

      await tx.auditLog.create({
        data: {
          adminId,
          action: "LEADERBOARD_REWARDS_PREPARED",
          entityType: "LEADERBOARD_PERIOD",
          entityId: `${period}:${periodStart.toISOString()}`,
          details: {
            period,
            periodStart: periodStart.toISOString(),
            periodEnd: periodEnd.toISOString(),
            payoutCount: payoutRows.length,
            totalRewardAmount: payoutRows
              .reduce(
                (sum, row) => sum.plus(row.rewardAmount),
                new Prisma.Decimal(0),
              )
              .toFixed(2),
          },
        },
      });

      return {
        created: payoutRows.length,
        alreadyPrepared: false,
        periodStart,
        periodEnd,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5000,
      timeout: 20000,
    },
  );
}

/**
 * Processes pending and failed payouts.
 *
 * Wallet posting and payout status updates are deliberately separate:
 * if wallet posting succeeds but the payout update fails, retrying uses
 * the same idempotency key and safely recovers the existing operation.
 */
export async function processLeaderboardRewardPayouts({
  period,
  adminId,
  now = new Date(),
}: ProcessInput) {
  const prepared = await prepareLeaderboardRewardPayouts({
    period,
    adminId,
    now,
  });

  const payouts = await prisma.leaderboardRewardPayout.findMany({
    where: {
      periodType: period,
      periodStart: prepared.periodStart,
      status: {
        in: [
          LeaderboardRewardStatus.PENDING,
          LeaderboardRewardStatus.FAILED,
        ],
      },
    },
    orderBy: [
      { rank: "asc" },
      { createdAt: "asc" },
    ],
  });

  let paid = 0;
  let failed = 0;
  let alreadyProcessed = 0;

  for (const payout of payouts) {
    try {
      const wallet = await prisma.wallet.findUnique({
        where: {
          userId_type: {
            userId: payout.userId,
            type: WalletType.MAIN,
          },
        },
        select: {
          id: true,
        },
      });

      if (!wallet) {
        throw new Error("Player Main Wallet was not found.");
      }

      const idempotencyKey = [
        "leaderboard-reward",
        payout.periodType,
        payout.periodStart.toISOString().slice(0, 10),
        payout.userId,
      ].join(":");

      const description = `Leaderboard ${payout.periodType} reward - rank ${payout.rank}`;

      const posting = await postWalletOperation({
        type: FinancialOperationType.LEADERBOARD_REWARD,
        idempotencyKey,
        description,
        reference: `LB:${payout.periodType}:${payout.periodStart
          .toISOString()
          .slice(0, 10)}:${payout.userId}`,
        walletChanges: [
          {
            walletId: wallet.id,
            direction: "CREDIT",
            amount: new Prisma.Decimal(payout.rewardAmount),
          },
        ],
        counterEntries: [
          {
            accountCode: "LEADERBOARD_REWARD_EXPENSE",
            side: LedgerEntrySide.DEBIT,
            amount: new Prisma.Decimal(payout.rewardAmount),
            memo: description,
          },
        ],
      });

      const updated = await prisma.$transaction(async (tx) => {
        const result = await tx.leaderboardRewardPayout.updateMany({
          where: {
            id: payout.id,
            status: {
              in: [
                LeaderboardRewardStatus.PENDING,
                LeaderboardRewardStatus.FAILED,
              ],
            },
          },
          data: {
            status: LeaderboardRewardStatus.PAID,
            financialOperationId: posting.operation.id,
            paidAt: new Date(),
            failureReason: null,
          },
        });

        if (result.count === 1) {
          await tx.auditLog.create({
            data: {
              adminId,
              action: "LEADERBOARD_REWARD_PAID",
              entityType: "LEADERBOARD_REWARD_PAYOUT",
              entityId: payout.id,
              details: {
                userId: payout.userId,
                periodType: payout.periodType,
                periodStart: payout.periodStart.toISOString(),
                rank: payout.rank,
                rewardAmount: payout.rewardAmount.toString(),
                financialOperationId: posting.operation.id,
                alreadyProcessed: posting.alreadyProcessed,
              },
            },
          });
        }

        return result.count;
      });

      if (updated === 1) {
        paid += 1;

        if (posting.alreadyProcessed) {
          alreadyProcessed += 1;
        }
      }
    } catch (error) {
      const reason =
        error instanceof Error
          ? error.message.slice(0, 500)
          : "Unknown leaderboard payout error.";

      await prisma.$transaction(async (tx) => {
        const updated = await tx.leaderboardRewardPayout.updateMany({
          where: {
            id: payout.id,
            status: {
              in: [
                LeaderboardRewardStatus.PENDING,
                LeaderboardRewardStatus.FAILED,
              ],
            },
          },
          data: {
            status: LeaderboardRewardStatus.FAILED,
            failureReason: reason,
          },
        });

        if (updated.count === 1) {
          await tx.auditLog.create({
            data: {
              adminId,
              action: "LEADERBOARD_REWARD_FAILED",
              entityType: "LEADERBOARD_REWARD_PAYOUT",
              entityId: payout.id,
              details: {
                userId: payout.userId,
                periodType: payout.periodType,
                rank: payout.rank,
                failureReason: reason,
              },
            },
          });
        }
      });

      failed += 1;
    }
  }

  const [paidCount, failedCount, pendingCount] = await Promise.all([
    prisma.leaderboardRewardPayout.count({
      where: {
        periodType: period,
        periodStart: prepared.periodStart,
        status: LeaderboardRewardStatus.PAID,
      },
    }),
    prisma.leaderboardRewardPayout.count({
      where: {
        periodType: period,
        periodStart: prepared.periodStart,
        status: LeaderboardRewardStatus.FAILED,
      },
    }),
    prisma.leaderboardRewardPayout.count({
      where: {
        periodType: period,
        periodStart: prepared.periodStart,
        status: LeaderboardRewardStatus.PENDING,
      },
    }),
  ]);

  return {
    period,
    periodStart: prepared.periodStart,
    periodEnd: prepared.periodEnd,
    preparedCount: prepared.created,
    paidThisRun: paid,
    failedThisRun: failed,
    recoveredExistingOperations: alreadyProcessed,
    paidCount,
    failedCount,
    pendingCount,
  };
}