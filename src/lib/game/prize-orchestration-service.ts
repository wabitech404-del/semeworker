
import "server-only";

import {
  RoundStatus,
} from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { evaluateRoundPrizeEligibility } from "@/lib/game/prize-round-service";
import { calculatePrizeDistribution } from "@/lib/game/prize-calculator";
import { settleRoundPrizes } from "@/lib/game/prize-settlement-service";

export async function processRoundPrizes(input: { roundId: string }) {
  const roundId = input.roundId.trim();

  if (!roundId) {
    throw new Error("ROUND_ID_REQUIRED");
  }

  const eligibility = await evaluateRoundPrizeEligibility(roundId);

  const ranks = eligibility.prizeRanks.map((rank) => ({
    id: rank.id,
    sourcePrizeRankId: rank.sourcePrizeRankId,
    name: rank.name,
    rankOrder: rank.rankOrder,
    allocationPct: rank.allocationPct,
    carryForwardAmount: rank.carryForwardAmount,
  }));

  const eligibleCards = eligibility.eligibleCards.flatMap((card) =>
    card.eligibleRanks.map((eligibleRank) => ({
      cardId: card.cardId,
      rankSnapshotId: eligibleRank.snapshotRankId,
      matchedPattern: eligibleRank.matchedPattern,
    })),
  );

  const calculation = calculatePrizeDistribution({
    grossCardSales: eligibility.grossCardSales,
    prizePoolPercent: eligibility.prizePoolPercent,
    ranks,
    eligibleCards,
  });

  const reconciledTotal = calculation.totalDistributed.plus(
    calculation.totalUnawarded,
  );

  if (!reconciledTotal.equals(calculation.totalPrizePool)) {
    throw new Error("PRIZE_CALCULATION_RECONCILIATION_FAILED");
  }

  // Pay winners using the existing idempotent settlement service.
  const settlement = await settleRoundPrizes({
    roundId,
    calculation,
  });

  // Complete the round only after all settlement work succeeds.
  const completed = await prisma.gameRound.updateMany({
    where: {
      id: roundId,
      status: RoundStatus.SETTLING,
    },
    data: {
      status: RoundStatus.COMPLETED,
      completedAt: new Date(),
    },
  });

  // Another worker may have completed the same round.
  // Accept that outcome, but reject unexpected status changes.
  if (completed.count === 0) {
    const currentRound = await prisma.gameRound.findUnique({
      where: { id: roundId },
      select: { status: true },
    });

    if (currentRound?.status !== RoundStatus.COMPLETED) {
      throw new Error("ROUND_COMPLETION_FAILED");
    }
  }

  return {
    roundId,
    status: RoundStatus.COMPLETED,
    eligibility: {
      totalCards: eligibility.totalCards,
      eligibleRoundCardCount: eligibility.eligibleRoundCardCount,
      totalDraws: eligibility.totalDraws,
      eligibleCardCount: eligibility.eligibleCardCount,
      eligibleCardRankCount: eligibleCards.length,
    },
    calculation: {
      grossCardSales: calculation.grossCardSales,
      prizePoolPercent: calculation.prizePoolPercent,
      newPrizePool: calculation.newPrizePool,
      totalCarryForward: calculation.totalCarryForward,
      totalPrizePool: calculation.totalPrizePool,
      totalAllocatedToRanks: calculation.totalAllocatedToRanks,
      totalDistributed: calculation.totalDistributed,
      totalUnawarded: calculation.totalUnawarded,
      ranks: calculation.ranks,
    },
    settlement,
  };
}
