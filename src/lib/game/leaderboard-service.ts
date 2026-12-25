
import "server-only";

import { Prisma } from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";

export type LeaderboardPeriod =
  | "TODAY"
  | "WEEK"
  | "MONTH"
  | "ALL_TIME";

export type LeaderboardStanding = {
  rank: number;
  userId: string;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  totalPrizeAmount: Prisma.Decimal;
  winningCardCount: number;
};

type Tx = Prisma.TransactionClient;

const TIME_ZONE = "Africa/Addis_Ababa";

function getAddisAbabaDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
  };
}

/**
 * Converts an Addis Ababa calendar date into its UTC instant.
 * Ethiopia does not currently observe daylight saving time.
 */
function addisAbabaMidnightUtc(
  year: number,
  month: number,
  day: number,
): Date {
  return new Date(
    Date.UTC(year, month - 1, day) - 3 * 60 * 60 * 1000,
  );
}

export function getLeaderboardPeriodStart(
  period: LeaderboardPeriod,
  now: Date = new Date(),
): Date {
  const { year, month, day } = getAddisAbabaDateParts(now);

  switch (period) {
    case "TODAY":
      return addisAbabaMidnightUtc(year, month, day);

    case "WEEK": {
      // Use UTC weekday with calendar components, not the original instant.
      const weekday = new Date(
        Date.UTC(year, month - 1, day),
      ).getUTCDay();

      const daysSinceMonday = (weekday + 6) % 7;

      const monday = new Date(
        Date.UTC(year, month - 1, day - daysSinceMonday),
      );

      return addisAbabaMidnightUtc(
        monday.getUTCFullYear(),
        monday.getUTCMonth() + 1,
        monday.getUTCDate(),
      );
    }

    case "MONTH":
      return addisAbabaMidnightUtc(year, month, 1);

    case "ALL_TIME":
      return new Date("1970-01-01T00:00:00.000Z");
  }
}

/**
 * Shared transaction lock for leaderboard calculation and reward payouts.
 *
 * The payout service must acquire this same lock before creating payout
 * records. This prevents calculation and payout processing from modifying
 * the same period concurrently.
 */
export async function lockLeaderboardPeriod(
  tx: Tx,
  period: LeaderboardPeriod,
  periodStart: Date,
): Promise<void> {
  const lockKey = [
    "tenkir-bingo-leaderboard",
    period,
    periodStart.toISOString(),
  ].join(":");

  await tx.$executeRaw`
    SELECT pg_advisory_xact_lock(
      hashtext(${lockKey})::bigint
    )
  `;
}

function calculateStandings(
  entries: Array<{
    userId: string;
    totalPrizeAmount: Prisma.Decimal;
    winningCardCount: number;
    user: {
      telegramUsername: string | null;
      firstName: string | null;
      lastName: string | null;
    };
  }>,
): LeaderboardStanding[] {
  let previousAmount: Prisma.Decimal | null = null;
  let previousCardCount: number | null = null;
  let currentRank = 0;

  return entries.map((entry, index) => {
    const isTie =
      previousAmount !== null &&
      previousAmount.equals(entry.totalPrizeAmount) &&
      previousCardCount === entry.winningCardCount;

    if (!isTie) {
      currentRank = index + 1;
    }

    previousAmount = entry.totalPrizeAmount;
    previousCardCount = entry.winningCardCount;

    return {
      rank: currentRank,
      userId: entry.userId,
      username: entry.user.telegramUsername,
      firstName: entry.user.firstName,
      lastName: entry.user.lastName,
      totalPrizeAmount: entry.totalPrizeAmount,
      winningCardCount: entry.winningCardCount,
    };
  });
}

export async function getLeaderboard(input: {
  period: LeaderboardPeriod;
  limit?: number;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const periodStart = getLeaderboardPeriodStart(input.period, now);
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 100);

  const entries = await prisma.leaderboardEntry.findMany({
    where: {
      periodType: input.period,
      periodStart,
    },
    orderBy: [
      { totalPrizeAmount: "desc" },
      { winningCardCount: "desc" },
      { userId: "asc" },
    ],
    select: {
      userId: true,
      totalPrizeAmount: true,
      winningCardCount: true,
      user: {
        select: {
          telegramUsername: true,
          firstName: true,
          lastName: true,
        },
      },
    },
  });

  const standings = calculateStandings(entries);

  return {
    period: input.period,
    periodStart,
    totalPlayers: standings.length,
    standings: standings.slice(0, limit),
  };
}

export async function calculateLeaderboard(input: {
  period: LeaderboardPeriod;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const periodStart = getLeaderboardPeriodStart(input.period, now);

  return prisma.$transaction(
    async (tx) => {
      // Serialize calculations and payout processing for this period.
      await lockLeaderboardPeriod(
        tx,
        input.period,
        periodStart,
      );

      /**
       * Once payout records exist, the standings are treated as a
       * confirmed payout snapshot. Do not recalculate or modify them.
       *
       * This includes PENDING and FAILED payouts so retries cannot
       * silently change the eligible players or their ranks.
       */
      const existingPayoutCount =
        await tx.leaderboardRewardPayout.count({
          where: {
            periodType: input.period,
            periodStart,
          },
        });

      if (existingPayoutCount > 0) {
        const savedEntries = await tx.leaderboardEntry.findMany({
          where: {
            periodType: input.period,
            periodStart,
          },
          orderBy: [
            { totalPrizeAmount: "desc" },
            { winningCardCount: "desc" },
            { userId: "asc" },
          ],
          select: {
            userId: true,
            totalPrizeAmount: true,
            winningCardCount: true,
            calculatedAt: true,
            user: {
              select: {
                telegramUsername: true,
                firstName: true,
                lastName: true,
              },
            },
          },
        });

        const standings = calculateStandings(savedEntries);

        const calculatedAt = savedEntries.reduce<Date | null>(
          (latest, entry) => {
            if (!latest || entry.calculatedAt > latest) {
              return entry.calculatedAt;
            }

            return latest;
          },
          null,
        );

        return {
          period: input.period,
          periodStart,
          calculatedAt: calculatedAt ?? now,
          totalPlayers: standings.length,
          standings,
          frozen: true,
        };
      }

      // Read source prize results inside the same transaction.
      const prizeResults = await tx.prizeResult.findMany({
        where: {
          paidAt: {
            not: null,
            lte: now,
          },
          round: {
            status: "COMPLETED",
            completedAt: {
              gte: periodStart,
              lte: now,
            },
          },
        },
        select: {
          cardId: true,
          prizeAmount: true,
          card: {
            select: {
              userId: true,
            },
          },
        },
      });

      const totals = new Map<
        string,
        {
          totalPrizeAmount: Prisma.Decimal;
          winningCards: Set<string>;
        }
      >();

      for (const result of prizeResults) {
        const userId = result.card.userId;

        let entry = totals.get(userId);

        if (!entry) {
          entry = {
            totalPrizeAmount: new Prisma.Decimal(0),
            winningCards: new Set<string>(),
          };

          totals.set(userId, entry);
        }

        entry.totalPrizeAmount = entry.totalPrizeAmount.plus(
          result.prizeAmount,
        );

        entry.winningCards.add(result.cardId);
      }

      const sorted = [...totals.entries()]
        .map(([userId, value]) => ({
          userId,
          totalPrizeAmount: value.totalPrizeAmount,
          winningCardCount: value.winningCards.size,
        }))
        .sort(
          (a, b) =>
            b.totalPrizeAmount.comparedTo(a.totalPrizeAmount) ||
            b.winningCardCount - a.winningCardCount ||
            a.userId.localeCompare(b.userId),
        );

      const userIds = sorted.map((entry) => entry.userId);

      const users = userIds.length
        ? await tx.user.findMany({
            where: {
              id: {
                in: userIds,
              },
            },
            select: {
              id: true,
              telegramUsername: true,
              firstName: true,
              lastName: true,
            },
          })
        : [];

      const userMap = new Map(
        users.map((user) => [user.id, user]),
      );

      const standings = calculateStandings(
        sorted.map((entry) => {
          const user = userMap.get(entry.userId);

          return {
            ...entry,
            user: {
              telegramUsername: user?.telegramUsername ?? null,
              firstName: user?.firstName ?? null,
              lastName: user?.lastName ?? null,
            },
          };
        }),
      );

      // Remove stale entries before writing the new complete snapshot.
      if (userIds.length > 0) {
        await tx.leaderboardEntry.deleteMany({
          where: {
            periodType: input.period,
            periodStart,
            userId: {
              notIn: userIds,
            },
          },
        });
      } else {
        await tx.leaderboardEntry.deleteMany({
          where: {
            periodType: input.period,
            periodStart,
          },
        });
      }

      for (const standing of standings) {
        await tx.leaderboardEntry.upsert({
          where: {
            userId_periodType_periodStart: {
              userId: standing.userId,
              periodType: input.period,
              periodStart,
            },
          },
          create: {
            userId: standing.userId,
            periodType: input.period,
            periodStart,
            totalPrizeAmount: standing.totalPrizeAmount,
            winningCardCount: standing.winningCardCount,
            calculatedAt: now,
          },
          update: {
            totalPrizeAmount: standing.totalPrizeAmount,
            winningCardCount: standing.winningCardCount,
            calculatedAt: now,
          },
        });
      }

      return {
        period: input.period,
        periodStart,
        calculatedAt: now,
        totalPlayers: standings.length,
        standings,
        frozen: false,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5000,
      timeout: 20000,
    },
  );
}
