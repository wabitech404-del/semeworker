
import "server-only";

import { Prisma, PrizePatternType } from "@/generated/prisma/client";

export type PrizeRankCalculationInput = {
  id: string;
  sourcePrizeRankId: string | null;
  name: string;
  rankOrder: number;
  allocationPct: Prisma.Decimal | string | number;
  carryForwardAmount: Prisma.Decimal | string | number;
};

export type EligiblePrizeCardInput = {
  cardId: string;
  rankSnapshotId: string;
  matchedPattern: PrizePatternType;
};

export type CardPrizeAllocation = {
  cardId: string;
  rankSnapshotId: string;
  sourcePrizeRankId: string | null;
  rankName: string;
  rankOrder: number;
  matchedPattern: PrizePatternType;
  prizeAmount: Prisma.Decimal;
};

export type RankPrizeCalculation = {
  rankSnapshotId: string;
  sourcePrizeRankId: string | null;
  rankName: string;
  rankOrder: number;
  allocationPct: Prisma.Decimal;
  rankPool: Prisma.Decimal;
  eligibleCardCount: number;
  distributedAmount: Prisma.Decimal;
  unawardedAmount: Prisma.Decimal;
  cardAllocations: CardPrizeAllocation[];
};

export type PrizeCalculationResult = {
  grossCardSales: Prisma.Decimal;
  prizePoolPercent: Prisma.Decimal;
  newPrizePool: Prisma.Decimal;
  totalCarryForward: Prisma.Decimal;
  totalPrizePool: Prisma.Decimal;
  totalAllocatedToRanks: Prisma.Decimal;
  totalDistributed: Prisma.Decimal;
  totalUnawarded: Prisma.Decimal;
  ranks: RankPrizeCalculation[];
  cardAllocations: CardPrizeAllocation[];
};

type InternalRank = {
  rank: PrizeRankCalculationInput;
  percentage: Prisma.Decimal;
  carryForwardCents: number;
  floorCents: number;
  fractionalRemainder: Prisma.Decimal;
  rankPoolCents: number;
};

function toDecimal(
  value: Prisma.Decimal | string | number,
  fieldName: string,
): Prisma.Decimal {
  const decimal = new Prisma.Decimal(value);

  if (!decimal.isFinite() || decimal.isNegative()) {
    throw new Error(`${fieldName} must be a valid non-negative amount.`);
  }

  return decimal;
}

function toCents(value: Prisma.Decimal): number {
  if (value.decimalPlaces() > 2) {
    throw new Error("ETB amounts cannot have more than two decimal places.");
  }

  const cents = value.mul(100);

  if (!cents.isInteger()) {
    throw new Error("Invalid ETB amount precision.");
  }

  const result = cents.toNumber();

  if (!Number.isSafeInteger(result)) {
    throw new Error("Prize amount exceeds the supported calculation range.");
  }

  return result;
}

function fromCents(cents: number): Prisma.Decimal {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new Error("Invalid prize amount in cents.");
  }

  return new Prisma.Decimal(cents).div(100).toDecimalPlaces(2);
}

function validateRankPercentages(
  ranks: PrizeRankCalculationInput[],
): InternalRank[] {
  if (ranks.length === 0) {
    throw new Error("At least one prize rank is required.");
  }

  const ids = new Set<string>();
  const orders = new Set<number>();

  const internalRanks: InternalRank[] = ranks.map((rank) => {
    if (!rank.id.trim()) {
      throw new Error("Every prize rank must have an ID.");
    }

    if (ids.has(rank.id)) {
      throw new Error("Duplicate prize rank snapshot ID.");
    }

    if (!Number.isInteger(rank.rankOrder) || rank.rankOrder < 1) {
      throw new Error("Prize rank order must be a positive integer.");
    }

    if (orders.has(rank.rankOrder)) {
      throw new Error("Duplicate prize rank order.");
    }

    ids.add(rank.id);
    orders.add(rank.rankOrder);

    const percentage = toDecimal(
      rank.allocationPct,
      `Allocation percentage for ${rank.name}`,
    );

    const carryForwardAmount = toDecimal(
      rank.carryForwardAmount,
      `Carry-forward amount for ${rank.name}`,
    );

    const carryForwardCents = toCents(carryForwardAmount);

    if (percentage.lte(0) || percentage.gt(100)) {
      throw new Error(
        `Invalid allocation percentage for rank ${rank.name}.`,
      );
    }

    if (percentage.decimalPlaces() > 2) {
      throw new Error(
        `Rank ${rank.name} allocation cannot exceed two decimal places.`,
      );
    }

    return {
      rank,
      percentage,
      carryForwardCents,
      floorCents: 0,
      fractionalRemainder: new Prisma.Decimal(0),
      rankPoolCents: 0,
    };
  });

  const totalPercentage = internalRanks.reduce(
    (sum, item) => sum.plus(item.percentage),
    new Prisma.Decimal(0),
  );

  if (!totalPercentage.equals(100)) {
    throw new Error(
      `Prize rank allocations must total exactly 100%. Current total: ${totalPercentage.toFixed(2)}%.`,
    );
  }

  return internalRanks.sort(
    (a, b) =>
      a.rank.rankOrder - b.rank.rankOrder ||
      a.rank.id.localeCompare(b.rank.id),
  );
}

/**
 * Calculates each rank's pool using largest-remainder allocation.
 *
 * The rank pools always add up to the total prize pool in cents.
 */
function allocateRankPoolCents(
  totalPrizePoolCents: number,
  ranks: InternalRank[],
): void {
  const totalCents = new Prisma.Decimal(totalPrizePoolCents);

  let assignedCents = 0;

  for (const item of ranks) {
    const exactCents = totalCents
      .mul(item.percentage)
      .div(100);

    const floorCents = exactCents.toDecimalPlaces(
      0,
      Prisma.Decimal.ROUND_DOWN,
    ).toNumber();

    item.floorCents = floorCents;
    item.rankPoolCents = floorCents;
    item.fractionalRemainder = exactCents.minus(floorCents);

    assignedCents += floorCents;
  }

  let remainingCents = totalPrizePoolCents - assignedCents;

  const remainderOrder = [...ranks].sort(
    (a, b) =>
      b.fractionalRemainder.comparedTo(a.fractionalRemainder) ||
      a.rank.rankOrder - b.rank.rankOrder ||
      a.rank.id.localeCompare(b.rank.id),
  );

  for (let index = 0; remainingCents > 0; index++) {
    const item = remainderOrder[index];

    if (!item) {
      throw new Error("Unable to distribute rank rounding remainder.");
    }

    item.rankPoolCents += 1;
    remainingCents -= 1;
  }
}

/**
 * Divides a rank's pool equally among its eligible cards.
 *
 * Any remaining cents go to cards in stable card-ID order.
 */
function splitRankPool(
  rankPoolCents: number,
  eligibleCards: EligiblePrizeCardInput[],
  rank: PrizeRankCalculationInput,
): CardPrizeAllocation[] {
  if (eligibleCards.length === 0 || rankPoolCents === 0) {
    return [];
  }

  const sortedCards = [...eligibleCards].sort((a, b) =>
    a.cardId.localeCompare(b.cardId),
  );

  const baseShare = Math.floor(
    rankPoolCents / sortedCards.length,
  );

  const remainder = rankPoolCents % sortedCards.length;

  return sortedCards.map((card, index) => {
    const cardCents = baseShare + (index < remainder ? 1 : 0);

    return {
      cardId: card.cardId,
      rankSnapshotId: rank.id,
      sourcePrizeRankId: rank.sourcePrizeRankId,
      rankName: rank.name,
      rankOrder: rank.rankOrder,
      matchedPattern: card.matchedPattern,
      prizeAmount: fromCents(cardCents),
    };
  });
}

export function calculatePrizeDistribution(input: {
  grossCardSales: Prisma.Decimal | string | number;
  prizePoolPercent: Prisma.Decimal | string | number;
  ranks: PrizeRankCalculationInput[];
  eligibleCards: EligiblePrizeCardInput[];
}): PrizeCalculationResult {
  const grossCardSales = toDecimal(
    input.grossCardSales,
    "Gross card sales",
  );

  const prizePoolPercent = toDecimal(
    input.prizePoolPercent,
    "Prize pool percentage",
  );

  if (prizePoolPercent.gt(100)) {
    throw new Error("Prize pool percentage cannot exceed 100%.");
  }

  if (prizePoolPercent.decimalPlaces() > 2) {
    throw new Error(
      "Prize pool percentage cannot exceed two decimal places.",
    );
  }

  const grossSalesCents = toCents(grossCardSales);

    const newPrizePoolCents = new Prisma.Decimal(grossSalesCents)
    .mul(prizePoolPercent)
    .div(100)
    .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP)
    .toNumber();

  if (!Number.isSafeInteger(newPrizePoolCents)) {
    throw new Error("Calculated prize pool exceeds the supported range.");
  }

  const ranks = validateRankPercentages(input.ranks);

  const rankIds = new Set(ranks.map((item) => item.rank.id));
  const seenEligibleCards = new Set<string>();

  for (const card of input.eligibleCards) {
    if (!card.cardId.trim()) {
      throw new Error("Eligible card ID is required.");
    }

    if (!rankIds.has(card.rankSnapshotId)) {
      throw new Error(
        `Unknown rank snapshot for eligible card ${card.cardId}.`,
      );
    }

    const uniqueKey = `${card.cardId}:${card.rankSnapshotId}`;

    if (seenEligibleCards.has(uniqueKey)) {
      throw new Error(
        `Duplicate eligibility for card ${card.cardId} and rank ${card.rankSnapshotId}.`,
      );
    }

    seenEligibleCards.add(uniqueKey);
  }

  // Rank percentages apply ONLY to the new prize pool.
  allocateRankPoolCents(newPrizePoolCents, ranks);

  // Add each rank's existing carry-forward after allocating
  // the new prize pool by percentage.
  for (const item of ranks) {
    item.rankPoolCents += item.carryForwardCents;
  }

  const totalCarryForwardCents = ranks.reduce(
    (sum, item) => sum + item.carryForwardCents,
    0,
  );

  if (!Number.isSafeInteger(totalCarryForwardCents)) {
    throw new Error("Total carry-forward amount exceeds the supported range.");
  }

  const totalPrizePoolCents =
    newPrizePoolCents + totalCarryForwardCents;

  if (!Number.isSafeInteger(totalPrizePoolCents)) {
    throw new Error("Total prize pool exceeds the supported range.");
  }

  const rankResults: RankPrizeCalculation[] = [];

  for (const item of ranks) {
    const eligibleForRank = input.eligibleCards.filter(
      (card) => card.rankSnapshotId === item.rank.id,
    );

    const cardAllocations = splitRankPool(
      item.rankPoolCents,
      eligibleForRank,
      item.rank,
    );

    const distributedCents = cardAllocations.reduce(
      (sum, allocation) => sum + toCents(allocation.prizeAmount),
      0,
    );

    const unawardedCents =
      item.rankPoolCents - distributedCents;

    rankResults.push({
      rankSnapshotId: item.rank.id,
      sourcePrizeRankId: item.rank.sourcePrizeRankId,
      rankName: item.rank.name,
      rankOrder: item.rank.rankOrder,
      allocationPct: item.percentage,
      rankPool: fromCents(item.rankPoolCents),
      eligibleCardCount: eligibleForRank.length,
      distributedAmount: fromCents(distributedCents),
      unawardedAmount: fromCents(unawardedCents),
      cardAllocations,
    });
  }

  const allCardAllocations = rankResults.flatMap(
    (rank) => rank.cardAllocations,
  );

  const totalDistributedCents = allCardAllocations.reduce(
    (sum, allocation) => sum + toCents(allocation.prizeAmount),
    0,
  );

  const totalUnawardedCents = rankResults.reduce(
    (sum, rank) => sum + toCents(rank.unawardedAmount),
    0,
  );

  const totalAllocatedToRanksCents = rankResults.reduce(
    (sum, rank) => sum + toCents(rank.rankPool),
    0,
  );

  if (
    totalAllocatedToRanksCents !== totalPrizePoolCents ||
    totalDistributedCents + totalUnawardedCents !== totalPrizePoolCents
  ) {
    throw new Error("Prize calculation reconciliation failed.");
  }

  return {
    grossCardSales,
    prizePoolPercent,
    newPrizePool: fromCents(newPrizePoolCents),
    totalCarryForward: fromCents(totalCarryForwardCents),
    totalPrizePool: fromCents(totalPrizePoolCents),
    totalAllocatedToRanks: fromCents(totalAllocatedToRanksCents),
    totalDistributed: fromCents(totalDistributedCents),
    totalUnawarded: fromCents(totalUnawardedCents),
    ranks: rankResults,
    cardAllocations: allCardAllocations,
  };
}
