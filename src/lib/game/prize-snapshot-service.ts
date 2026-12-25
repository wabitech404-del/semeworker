
import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

const PERCENT_TOTAL = new Prisma.Decimal("100.00");
const ZERO = new Prisma.Decimal(0);

/**
 * Creates prize-rank snapshots inside an existing transaction.
 *
 * The caller is responsible for locking the scheduled round.
 * This allows snapshot creation and sales opening to commit atomically.
 */
export async function createRoundPrizeSnapshotInTransaction(
  tx: Prisma.TransactionClient,
  roundId: string,
) {
  const round = await tx.gameRound.findUnique({
    where: { id: roundId },
    select: {
      id: true,
      status: true,
      prizeRankSnapshots: {
        select: { id: true },
        take: 1,
      },
    },
  });

  if (!round) {
    throw new Error("ROUND_NOT_FOUND");
  }

  if (round.status !== "SCHEDULED") {
    throw new Error("ROUND_MUST_BE_SCHEDULED");
  }

  if (round.prizeRankSnapshots.length > 0) {
    throw new Error("PRIZE_SNAPSHOT_ALREADY_EXISTS");
  }

  const ranks = await tx.prizeRank.findMany({
    where: { status: "ACTIVE" },
    orderBy: { rankOrder: "asc" },
    include: {
      patterns: {
        select: { pattern: true },
      },
    },
  });

  if (ranks.length === 0) {
    throw new Error("NO_ACTIVE_PRIZE_RANKS");
  }

  const rankOrders = new Set<number>();
  const rankNames = new Set<string>();

  const totalAllocation = ranks.reduce(
    (total, rank) => total.plus(rank.allocationPct),
    ZERO,
  );

  if (!totalAllocation.equals(PERCENT_TOTAL)) {
    throw new Error("PRIZE_ALLOCATIONS_MUST_TOTAL_100");
  }

  for (const rank of ranks) {
    if (
      !rank.name.trim() ||
      !Number.isSafeInteger(rank.rankOrder) ||
      rank.rankOrder < 1
    ) {
      throw new Error(`INVALID_PRIZE_RANK:${rank.id}`);
    }

    if (rankOrders.has(rank.rankOrder) || rankNames.has(rank.name)) {
      throw new Error("DUPLICATE_PRIZE_RANK");
    }

    rankOrders.add(rank.rankOrder);
    rankNames.add(rank.name);

    if (
      !rank.allocationPct.isFinite() ||
      rank.allocationPct.lessThanOrEqualTo(ZERO) ||
      rank.allocationPct.greaterThan(PERCENT_TOTAL) ||
      rank.allocationPct.decimalPlaces() > 2
    ) {
      throw new Error(`INVALID_PRIZE_ALLOCATION:${rank.name}`);
    }

    if (rank.patterns.length === 0) {
      throw new Error(`PRIZE_RANK_HAS_NO_PATTERNS:${rank.name}`);
    }

    const patterns = rank.patterns.map((item) => item.pattern);

    if (new Set(patterns).size !== patterns.length) {
      throw new Error(`DUPLICATE_PRIZE_PATTERN:${rank.name}`);
    }
  }

  await tx.roundPrizeRank.createMany({
    data: ranks.map((rank) => ({
      roundId,
      sourcePrizeRankId: rank.id,
      name: rank.name,
      rankOrder: rank.rankOrder,
      allocationPct: rank.allocationPct,
    })),
  });

  const snapshots = await tx.roundPrizeRank.findMany({
    where: { roundId },
    select: {
      id: true,
      sourcePrizeRankId: true,
    },
  });

  const snapshotBySourceId = new Map(
    snapshots.map((snapshot) => [
      snapshot.sourcePrizeRankId,
      snapshot.id,
    ]),
  );

  const patternRows = ranks.flatMap((rank) => {
    const snapshotId = snapshotBySourceId.get(rank.id);

    if (!snapshotId) {
      throw new Error("PRIZE_SNAPSHOT_CREATION_FAILED");
    }

    return rank.patterns.map(({ pattern }) => ({
      roundPrizeRankId: snapshotId,
      pattern,
    }));
  });

  await tx.roundPrizeRankPattern.createMany({
    data: patternRows,
  });

  return {
    roundId,
    rankCount: ranks.length,
    patternCount: patternRows.length,
    totalAllocation: totalAllocation.toFixed(2),
  };
}

/**
 * Standalone wrapper for callers that do not already have a transaction.
 */
export async function createRoundPrizeSnapshot(roundId: string) {
  if (!roundId.trim()) {
    throw new Error("ROUND_ID_REQUIRED");
  }

  return prisma.$transaction(
    async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id
        FROM game_rounds
        WHERE id = ${roundId}::uuid
        FOR UPDATE
      `;

      if (locked.length === 0) {
        throw new Error("ROUND_NOT_FOUND");
      }

      return createRoundPrizeSnapshotInTransaction(tx, roundId);
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5000,
      timeout: 15000,
    },
  );
}
