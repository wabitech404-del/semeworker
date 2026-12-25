
import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

const ACTIVE_ROUND_STATUSES = [
  "SALES_OPEN",
  "DRAWING",
  "PAUSED",
  "SETTLING",
] as const;

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

export async function getPlayerPrizes(
  userId: string,
  requestedPage = 1,
  requestedLimit = DEFAULT_LIMIT,
) {
  const page = Math.max(1, Math.floor(requestedPage));
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, Math.floor(requestedLimit)),
  );

  const round = await prisma.gameRound.findFirst({
    where: {
      status: {
        in: [...ACTIVE_ROUND_STATUSES],
      },
    },
    orderBy: {
      roundNumber: "desc",
    },
    select: {
      id: true,
      roundNumber: true,
      status: true,
      configVersionId: true,
    },
  });

  let currentRound = null;

  if (round) {
    const [config, rankSnapshots, sales] = await Promise.all([
      prisma.gameConfigVersion.findUnique({
        where: {
          id: round.configVersionId,
        },
        select: {
          prizePoolPercent: true,
        },
      }),

      prisma.roundPrizeRank.findMany({
        where: {
          roundId: round.id,
        },
        orderBy: {
          rankOrder: "asc",
        },
        select: {
          id: true,
          name: true,
          rankOrder: true,
          allocationPct: true,
          patterns: {
            select: {
              pattern: true,
            },
          },
        },
      }),

      prisma.bingoCard.aggregate({
        where: {
          roundId: round.id,
          status: {
            not: "VOIDED",
          },
        },
        _sum: {
          purchasePrice: true,
        },
        _count: {
          _all: true,
        },
      }),
    ]);

    if (!config) {
      throw new Error("ROUND_CONFIG_NOT_FOUND");
    }

    const grossCardSales =
      sales._sum.purchasePrice ?? new Prisma.Decimal(0);

    const prizePoolPercent = config.prizePoolPercent;

    const totalPrizePool = grossCardSales
      .mul(prizePoolPercent)
      .div(100)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

    currentRound = {
      id: round.id,
      number: round.roundNumber.toString(),
      status: round.status,
      cardsSold: sales._count._all,
      grossCardSales: grossCardSales.toFixed(2),
      prizePoolPercent: prizePoolPercent.toFixed(2),
      totalPrizePool: totalPrizePool.toFixed(2),
      ranks: rankSnapshots.map((rank) => {
        const rankPool = totalPrizePool
          .mul(rank.allocationPct)
          .div(100)
          .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

        return {
          id: rank.id,
          name: rank.name,
          order: rank.rankOrder,
          allocationPercent: rank.allocationPct.toFixed(2),
          prizePool: rankPool.toFixed(2),
          patterns: rank.patterns.map((item) => item.pattern),
        };
      }),
    };
  }

  const where = {
    card: {
      userId,
    },
  };

  const [total, results] = await prisma.$transaction([
    prisma.prizeResult.count({ where }),
    prisma.prizeResult.findMany({
      where,
      orderBy: [
        { createdAt: "desc" },
        { id: "desc" },
      ],
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        prizeAmount: true,
        matchedPattern: true,
        paidAt: true,
        createdAt: true,
        round: {
          select: {
            roundNumber: true,
          },
        },
        card: {
          select: {
            cardNumber: true,
          },
        },
        prizeRank: {
          select: {
            name: true,
            rankOrder: true,
          },
        },
      },
    }),
  ]);

  return {
    currentRound,
    history: results.map((result) => ({
      id: result.id,
      amount: result.prizeAmount.toFixed(2),
      pattern: result.matchedPattern,
      paymentStatus: result.paidAt ? "PAID" : "PENDING",
      paidAt: result.paidAt?.toISOString() ?? null,
      createdAt: result.createdAt.toISOString(),
      roundNumber: result.round.roundNumber.toString(),
      cardNumber: result.card.cardNumber,
      rankName: result.prizeRank.name,
      rankOrder: result.prizeRank.rankOrder,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}
