
import {
  detectWinningPatterns,
  type WinningPattern,
} from "@/lib/game/pattern-detector";

export interface PrizeRankSnapshotInput {
  id: string;
  sourcePrizeRankId: string | null;
  name: string;
  rankOrder: number;
  allocationPct: string | number;
  patterns: Array<{
    pattern: WinningPattern;
  }>;
}

export interface CardEligibility {
  cardId: string;
  userId: string;
  eligibleRanks: Array<{
    snapshotRankId: string;
    sourcePrizeRankId: string | null;
    rankName: string;
    rankOrder: number;
    allocationPct: string;
    matchedPattern: WinningPattern;
  }>;
}

export function evaluateCardPrizeEligibility(input: {
  cardId: string;
  userId: string;
  cardNumbers: unknown;
  drawnNumbers: number[];
  prizeRanks: PrizeRankSnapshotInput[];
}): CardEligibility {
  const detection = detectWinningPatterns(
    input.cardNumbers,
    input.drawnNumbers,
  );

  const matchedPatterns = new Set(detection.matchedPatterns);

  const eligibleRanks = input.prizeRanks
    .slice()
    .sort((a, b) => a.rankOrder - b.rankOrder)
    .flatMap((rank) => {
      const matchedPattern = rank.patterns
        .map((item) => item.pattern)
        .sort()
        .find((pattern) => matchedPatterns.has(pattern));

      if (!matchedPattern) {
        return [];
      }

      return [{
        snapshotRankId: rank.id,
        sourcePrizeRankId: rank.sourcePrizeRankId,
        rankName: rank.name,
        rankOrder: rank.rankOrder,
        allocationPct: String(rank.allocationPct),
        matchedPattern,
      }];
    });

  return {
    cardId: input.cardId,
    userId: input.userId,
    eligibleRanks,
  };
}
