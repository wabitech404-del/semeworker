
import "server-only";

import {
  FinancialOperationType,
  LedgerEntrySide,
  Prisma,
  RoundStatus,
  WalletType,
} from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { postWalletOperation } from "@/lib/finance/wallet-posting";
import type { PrizeCalculationResult } from "@/lib/game/prize-calculator";

type SettlementSummary = {
  roundId: string;
  processedCount: number;
  alreadyProcessedCount: number;
  totalPaidToPlayers: Prisma.Decimal;
  totalSystemWinnings: Prisma.Decimal;
  totalAwarded: Prisma.Decimal;
};

function makePrizeIdempotencyKey(input: {
  roundId: string;
  cardId: string;
  rankSnapshotId: string;
}) {
  return [
    "prize",
    input.roundId,
    input.cardId,
    input.rankSnapshotId,
  ].join(":");
}

export async function settleRoundPrizes(input: {
  roundId: string;
  calculation: PrizeCalculationResult;
}): Promise<SettlementSummary> {
  if (!input.roundId.trim()) {
    throw new Error("Round ID is required.");
  }

  const round = await prisma.gameRound.findUnique({
    where: {
      id: input.roundId,
    },
    select: {
      id: true,
      roundNumber: true,
      status: true,
      prizeRankSnapshots: {
        select: {
          id: true,
          sourcePrizeRankId: true,
          name: true,
          rankOrder: true,
        },
      },
    },
  });

  if (!round) {
    throw new Error("Round not found.");
  }

  if (round.status !== RoundStatus.SETTLING) {
    throw new Error("The round must be in SETTLING status.");
  }

  if (input.calculation.cardAllocations.length === 0) {
    return {
      roundId: round.id,
      processedCount: 0,
      alreadyProcessedCount: 0,
      totalPaidToPlayers: new Prisma.Decimal(0),
      totalSystemWinnings: new Prisma.Decimal(0),
      totalAwarded: new Prisma.Decimal(0),
    };
  }

  const snapshotById = new Map(
    round.prizeRankSnapshots.map((snapshot) => [
      snapshot.id,
      snapshot,
    ]),
  );

  const cardIds = [
    ...new Set(
      input.calculation.cardAllocations.map(
        (allocation) => allocation.cardId,
      ),
    ),
  ];

  const cards = await prisma.bingoCard.findMany({
    where: {
      id: {
        in: cardIds,
      },
      roundId: round.id,
      status: {
        not: "VOIDED",
      },
    },
    select: {
      id: true,
      userId: true,
      user: {
        select: {
          isSystemPlayer: true,
        },
      },
    },
  });

  const cardById = new Map(
    cards.map((card) => [card.id, card]),
  );

  const summary: SettlementSummary = {
    roundId: round.id,
    processedCount: 0,
    alreadyProcessedCount: 0,
    totalPaidToPlayers: new Prisma.Decimal(0),
    totalSystemWinnings: new Prisma.Decimal(0),
    totalAwarded: new Prisma.Decimal(0),
  };

  const allocations = [...input.calculation.cardAllocations].sort(
    (a, b) =>
      a.rankOrder - b.rankOrder ||
      a.cardId.localeCompare(b.cardId),
  );

  for (const allocation of allocations) {
    if (allocation.prizeAmount.lte(0)) continue;

    const card = cardById.get(allocation.cardId);

    if (!card) {
      throw new Error(
        `Winning card ${allocation.cardId} was not found in this round.`,
      );
    }

    const snapshot = snapshotById.get(
      allocation.rankSnapshotId,
    );

    if (!snapshot) {
      throw new Error(
        `Prize rank snapshot ${allocation.rankSnapshotId} does not belong to this round.`,
      );
    }

    if (
      !snapshot.sourcePrizeRankId ||
      snapshot.sourcePrizeRankId !== allocation.sourcePrizeRankId
    ) {
      throw new Error(
        `Prize rank ${snapshot.name} has no matching source rank.`,
      );
    }

    const amount = new Prisma.Decimal(allocation.prizeAmount);

    if (!amount.isFinite() || amount.lte(0)) {
      throw new Error("Invalid winning prize amount.");
    }

    if (amount.decimalPlaces() > 2) {
      throw new Error(
        "Prize amount cannot exceed two decimal places.",
      );
    }

    const isBot = card.user.isSystemPlayer;

    // Idempotency: an existing result means this win was recorded.
    const existingResult = await prisma.prizeResult.findUnique({
      where: {
        roundId_cardId_prizeRankId: {
          roundId: round.id,
          cardId: card.id,
          prizeRankId: snapshot.sourcePrizeRankId,
        },
      },
    });

    if (existingResult) {
      if (!existingResult.prizeAmount.equals(amount)) {
        throw new Error(
          `Existing prize result amount does not match the calculation for card ${card.id}.`,
        );
      }

      summary.alreadyProcessedCount += 1;
      summary.totalAwarded = summary.totalAwarded.plus(amount);

      if (isBot) {
        summary.totalSystemWinnings =
          summary.totalSystemWinnings.plus(amount);
      } else {
        summary.totalPaidToPlayers =
          summary.totalPaidToPlayers.plus(amount);
      }

      continue;
    }

    // SYSTEM PLAYER: record the win without moving money.
    if (isBot) {
      try {
        await prisma.prizeResult.create({
          data: {
            roundId: round.id,
            cardId: card.id,
            prizeRankId: snapshot.sourcePrizeRankId,
            matchedPattern: allocation.matchedPattern,
            prizeAmount: amount,
            paidAt: new Date(),
          },
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          const dup = await prisma.prizeResult.findUnique({
            where: {
              roundId_cardId_prizeRankId: {
                roundId: round.id,
                cardId: card.id,
                prizeRankId: snapshot.sourcePrizeRankId,
              },
            },
          });

          if (!dup || !dup.prizeAmount.equals(amount)) {
            throw new Error(
              "Prize result conflict detected for system player.",
            );
          }
        } else {
          throw error;
        }
      }

      await prisma.bingoCard.updateMany({
        where: {
          id: card.id,
          roundId: round.id,
          status: {
            not: "VOIDED",
          },
        },
        data: {
          status: "WINNER",
        },
      });

      summary.processedCount += 1;
      summary.totalAwarded = summary.totalAwarded.plus(amount);
      summary.totalSystemWinnings =
        summary.totalSystemWinnings.plus(amount);

      continue;
    }

    // REAL PLAYER: wallet credit + ledger + PrizeResult.
    const mainWallet = await prisma.wallet.findUnique({
      where: {
        userId_type: {
          userId: card.userId,
          type: WalletType.MAIN,
        },
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (!mainWallet) {
      throw new Error(
        `MAIN wallet not found for player ${card.userId}.`,
      );
    }

    if (mainWallet.status !== "ACTIVE") {
      throw new Error(
        `MAIN wallet is not active for player ${card.userId}.`,
      );
    }

    const idempotencyKey = makePrizeIdempotencyKey({
      roundId: round.id,
      cardId: card.id,
      rankSnapshotId: snapshot.id,
    });

    const operation = await postWalletOperation({
      type: FinancialOperationType.PRIZE_PAYOUT,
      idempotencyKey,
      description: `Prize payout - Round ${round.roundNumber} - ${snapshot.name}`,
      reference: `${round.id}:${card.id}:${snapshot.id}`,
      walletChanges: [
        {
          walletId: mainWallet.id,
          direction: "CREDIT",
          amount,
        },
      ],
      counterEntries: [
        {
          accountCode: "PRIZE_EXPENSE",
          side: LedgerEntrySide.DEBIT,
          amount,
          memo: `Prize payout for round ${round.roundNumber}`,
        },
      ],
    });

    try {
      await prisma.prizeResult.create({
        data: {
          roundId: round.id,
          cardId: card.id,
          prizeRankId: snapshot.sourcePrizeRankId,
          matchedPattern: allocation.matchedPattern,
          prizeAmount: amount,
          paidAt: new Date(),
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const dup = await prisma.prizeResult.findUnique({
          where: {
            roundId_cardId_prizeRankId: {
              roundId: round.id,
              cardId: card.id,
              prizeRankId: snapshot.sourcePrizeRankId,
            },
          },
        });

        if (!dup || !dup.prizeAmount.equals(amount)) {
          throw new Error(
            "Prize result conflict detected after wallet posting.",
          );
        }
      } else {
        throw error;
      }
    }

    await prisma.bingoCard.updateMany({
      where: {
        id: card.id,
        roundId: round.id,
        status: {
          not: "VOIDED",
        },
      },
      data: {
        status: "WINNER",
      },
    });

    if (operation.alreadyProcessed) {
      summary.alreadyProcessedCount += 1;
    } else {
      summary.processedCount += 1;
    }

    summary.totalAwarded = summary.totalAwarded.plus(amount);
    summary.totalPaidToPlayers =
      summary.totalPaidToPlayers.plus(amount);
  }

  return summary;
}
