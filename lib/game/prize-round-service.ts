
import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { evaluateCardPrizeEligibility } from "@/lib/game/prize-eligibility";

async function evaluateRoundPrizeEligibilityWithClient(
  db: Prisma.TransactionClient,
  roundId: string,
  allowedStatuses: Array<"DRAWING" | "SETTLING">,
) {
  if (!roundId.trim()) {
    throw new Error("ROUND_ID_REQUIRED");
  }

  const round = await db.gameRound.findUnique({
    where: { id: roundId },
    select: {
      id: true,
      status: true,
      config: {
        select: {
          prizePoolPercent: true,
        },
      },
      prizeRankSnapshots: {
        orderBy: { rankOrder: "asc" },
        select: {
          id: true,
          sourcePrizeRankId: true,
          name: true,
          rankOrder: true,
          allocationPct: true,
          carryForwardAmount: true,
          patterns: {
            select: {
              pattern: true,
            },
          },
        },
      },
      draws: {
        where: { status: "CONFIRMED" },
        orderBy: { sequence: "asc" },
        select: {
          number: true,
        },
      },
      cards: {
        select: {
          id: true,
          userId: true,
          numbers: true,
          purchasePrice: true,
          status: true,
        },
      },
    },
  });

  if (!round) {
    throw new Error("ROUND_NOT_FOUND");
  }

  if (!allowedStatuses.includes(round.status as "DRAWING" | "SETTLING")) {
    throw new Error("ROUND_MUST_BE_DRAWING_OR_SETTLING");
  }

  if (round.prizeRankSnapshots.length === 0) {
    throw new Error("ROUND_PRIZE_SNAPSHOT_MISSING");
  }

  const prizeRanks = round.prizeRankSnapshots.map((rank) => ({
    ...rank,
    allocationPct: rank.allocationPct.toString(),
    carryForwardAmount: rank.carryForwardAmount.toString(),
  }));

  const drawnNumbers = round.draws.map((draw) => draw.number);

  const grossCardSales = round.cards.reduce(
    (total, card) => total.plus(card.purchasePrice),
    new Prisma.Decimal(0),
  );

  const eligibleRoundCards = round.cards.filter(
    (card) => card.status !== "VOIDED",
  );

  const results = eligibleRoundCards.map((card) =>
    evaluateCardPrizeEligibility({
      cardId: card.id,
      userId: card.userId,
      cardNumbers: card.numbers,
      drawnNumbers,
      prizeRanks,
    }),
  );

  const eligibleCards = results.filter(
    (result) => result.eligibleRanks.length > 0,
  );

  const rankWinnerCounts = prizeRanks.map((rank) => ({
    snapshotRankId: rank.id,
    rankName: rank.name,
    winnerCardCount: eligibleCards.filter((card) =>
      card.eligibleRanks.some(
        (eligibleRank) => eligibleRank.snapshotRankId === rank.id,
      ),
    ).length,
  }));

  const allPrizeRanksHaveWinner =
    rankWinnerCounts.length > 0 &&
    rankWinnerCounts.every((rank) => rank.winnerCardCount > 0);

  return {
    roundId: round.id,
    status: round.status,
    grossCardSales: grossCardSales.toString(),
    prizePoolPercent: round.config.prizePoolPercent.toString(),
    totalCards: round.cards.length,
    eligibleRoundCardCount: eligibleRoundCards.length,
    totalDraws: drawnNumbers.length,
    prizeRanks,
    eligibleCards,
    eligibleCardCount: eligibleCards.length,
    rankWinnerCounts,
    allPrizeRanksHaveWinner,
  };
}

/**
 * Used by the drawing worker while it holds the round row lock.
 * The caller must keep this evaluation inside the draw transaction.
 */
export async function evaluateRoundPrizeEligibilityInTransaction(
  tx: Prisma.TransactionClient,
  roundId: string,
) {
  return evaluateRoundPrizeEligibilityWithClient(
    tx,
    roundId,
    ["DRAWING", "SETTLING"],
  );
}

export async function evaluateRoundPrizeEligibility(roundId: string) {
  const result = await prisma.$transaction((tx) =>
    evaluateRoundPrizeEligibilityWithClient(
      tx,
      roundId,
      ["SETTLING"],
    ),
  );

  if (result.status !== "SETTLING") {
    throw new Error("ROUND_MUST_BE_SETTLING");
  }

  return result;
}