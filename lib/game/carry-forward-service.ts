
import "server-only";

import {
  CarryForwardStatus,
  Prisma,
  RoundStatus,
} from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";

const ZERO = new Prisma.Decimal(0);

type UnawardedRankInput = {
  sourceRoundPrizeRankId: string;
  amount: Prisma.Decimal | string | number;
};

function validateAmount(value: Prisma.Decimal | string | number) {
  const amount = new Prisma.Decimal(value);

  if (!amount.isFinite() || amount.isNegative()) {
    throw new Error(
      "Carry-forward amount must be a valid non-negative amount.",
    );
  }

  if (amount.decimalPlaces() > 2) {
    throw new Error(
      "Carry-forward amount cannot exceed two decimal places.",
    );
  }

  return amount;
}

async function lockRound(
  tx: Prisma.TransactionClient,
  roundId: string,
) {
  await tx.$queryRaw`
    SELECT id
    FROM game_rounds
    WHERE id = ${roundId}::uuid
    FOR UPDATE
  `;
}

/**
 * Records unawarded amounts separately for each prize rank.
 *
 * The rank name is read from the source round snapshot, not trusted
 * from the caller. Repeating the same request is idempotent.
 */
export async function recordRoundCarryForward(input: {
  sourceRoundId: string;
  unawardedRanks: UnawardedRankInput[];
}) {
  if (!input.sourceRoundId.trim()) {
    throw new Error("Source round ID is required.");
  }

  const normalized = new Map<string, Prisma.Decimal>();

  for (const item of input.unawardedRanks) {
    if (!item.sourceRoundPrizeRankId.trim()) {
      throw new Error("Source prize rank ID is required.");
    }

    if (normalized.has(item.sourceRoundPrizeRankId)) {
      throw new Error(
        `Duplicate unawarded rank: ${item.sourceRoundPrizeRankId}`,
      );
    }

    normalized.set(
      item.sourceRoundPrizeRankId,
      validateAmount(item.amount),
    );
  }

  return prisma.$transaction(
    async (tx) => {
      await lockRound(tx, input.sourceRoundId);

      const round = await tx.gameRound.findUnique({
        where: { id: input.sourceRoundId },
        select: {
          id: true,
          status: true,
          prizeRankSnapshots: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      });

      if (!round) {
        throw new Error("Source round not found.");
      }

      if (round.status !== RoundStatus.SETTLING) {
        throw new Error("Source round must be in SETTLING status.");
      }

      const sourceRanks = new Map(
        round.prizeRankSnapshots.map((rank) => [rank.id, rank]),
      );

      for (const rankId of normalized.keys()) {
        if (!sourceRanks.has(rankId)) {
          throw new Error(
            `Prize rank ${rankId} does not belong to source round ${round.id}.`,
          );
        }
      }

      const expectedRecords = [...normalized.entries()]
        .filter(([, amount]) => amount.greaterThan(ZERO))
        .map(([rankId, amount]) => ({
          sourceRoundPrizeRankId: rankId,
          sourceRankName: sourceRanks.get(rankId)!.name,
          amount,
        }));

      const existing = await tx.carryForward.findMany({
        where: { sourceRoundId: round.id },
        orderBy: { sourceRankName: "asc" },
      });

      if (existing.length > 0) {
        const existingByRank = new Map(
          existing.map((record) => [
            record.sourceRoundPrizeRankId,
            record,
          ]),
        );

        const sameRecords =
          existing.length === expectedRecords.length &&
          expectedRecords.every((expected) => {
            const record = existingByRank.get(
              expected.sourceRoundPrizeRankId,
            );

            return (
              !!record &&
              record.sourceRankName === expected.sourceRankName &&
              record.amount.equals(expected.amount)
            );
          });

        if (!sameRecords) {
          throw new Error(
            "Carry-forward records already exist with different rank amounts. Manual reconciliation is required.",
          );
        }

        return {
          records: existing,
          recordedCount: existing.length,
          alreadyRecorded: true,
        };
      }

      if (expectedRecords.length === 0) {
        return {
          records: [],
          recordedCount: 0,
          alreadyRecorded: false,
        };
      }

     const records = [];

for (const record of expectedRecords) {
  const created = await tx.carryForward.create({
    data: {
      sourceRoundId: round.id,
      sourceRoundPrizeRankId: record.sourceRoundPrizeRankId,
      sourceRankName: record.sourceRankName,
      amount: record.amount,
      status: CarryForwardStatus.PENDING,
    },
  });

  records.push(created);
}

      return {
        records,
        recordedCount: records.length,
        alreadyRecorded: false,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5_000,
      timeout: 15_000,
    },
  );
}

/**
 * Assigns pending carry-forwards only when the target round contains
 * a rank with the exact same name.
 *
 * Records without a matching rank remain PENDING for a later round.
 * The target rank's carryForwardAmount is incremented atomically.
 *
 * Call this only after the target round's prize-rank snapshots exist.
 */

/**
 * Assigns pending carry-forwards inside the caller's transaction.
 *
 * The caller must have locked the target round and created its
 * prize-rank snapshots before calling this function.
 */
export async function assignCarryForwardToRoundInTransaction(
  tx: Prisma.TransactionClient,
  targetRoundId: string,
) {
  const targetRound = await tx.gameRound.findUnique({
    where: { id: targetRoundId },
    select: {
      id: true,
      status: true,
      prizeRankSnapshots: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  if (!targetRound) {
    throw new Error("Target round not found.");
  }

  if (targetRound.status !== RoundStatus.SCHEDULED) {
    throw new Error(
      "Carry-forward can only be assigned to a SCHEDULED round.",
    );
  }

  if (targetRound.prizeRankSnapshots.length === 0) {
    throw new Error(
      "Target round prize snapshots must be created before assigning carry-forwards.",
    );
  }

  const targetRanksByName = new Map(
    targetRound.prizeRankSnapshots.map((rank) => [
      rank.name,
      rank,
    ]),
  );

  const pendingRecords = await tx.carryForward.findMany({
    where: {
      status: CarryForwardStatus.PENDING,
      targetRoundId: null,
      targetRoundPrizeRankId: null,
    },
    orderBy: [
      { createdAt: "asc" },
      { id: "asc" },
    ],
  });

  const assignedRecords: Array<{
    id: string;
    sourceRoundId: string;
    sourceRankName: string;
    targetRoundPrizeRankId: string;
    amount: Prisma.Decimal;
  }> = [];

  const unmatchedRecords: Array<{
    id: string;
    sourceRankName: string;
    amount: Prisma.Decimal;
  }> = [];

  for (const record of pendingRecords) {
    const targetRank = targetRanksByName.get(
      record.sourceRankName,
    );

    // Keep unmatched money pending for a future round
    // containing this exact rank name.
    if (!targetRank) {
      unmatchedRecords.push({
        id: record.id,
        sourceRankName: record.sourceRankName,
        amount: record.amount,
      });
      continue;
    }

    const updated = await tx.carryForward.updateMany({
      where: {
        id: record.id,
        status: CarryForwardStatus.PENDING,
        targetRoundId: null,
        targetRoundPrizeRankId: null,
      },
      data: {
        targetRoundId: targetRound.id,
        targetRoundPrizeRankId: targetRank.id,
        status: CarryForwardStatus.ASSIGNED,
        assignedAt: new Date(),
      },
    });

    if (updated.count !== 1) {
      throw new Error(
        `Carry-forward record ${record.id} changed during assignment.`,
      );
    }

    await tx.roundPrizeRank.update({
      where: { id: targetRank.id },
      data: {
        carryForwardAmount: {
          increment: record.amount,
        },
      },
    });

    assignedRecords.push({
      id: record.id,
      sourceRoundId: record.sourceRoundId,
      sourceRankName: record.sourceRankName,
      targetRoundPrizeRankId: targetRank.id,
      amount: record.amount,
    });
  }

  const totalAssigned = assignedRecords.reduce(
    (sum, record) => sum.plus(record.amount),
    ZERO,
  );

  return {
    targetRoundId: targetRound.id,
    assignedCount: assignedRecords.length,
    unmatchedCount: unmatchedRecords.length,
    totalAssigned,
    records: assignedRecords,
    unmatchedRecords,
  };
}

/**
 * Standalone wrapper for callers outside an existing transaction.
 *
 * Do not use this wrapper from round opening. Round opening must use
 * assignCarryForwardToRoundInTransaction() so assignment and opening
 * sales commit atomically.
 */
export async function assignCarryForwardToRound(input: {
  targetRoundId: string;
}) {
  if (!input.targetRoundId.trim()) {
    throw new Error("Target round ID is required.");
  }

  return prisma.$transaction(
    async (tx) => {
      await lockRound(tx, input.targetRoundId);

      return assignCarryForwardToRoundInTransaction(
        tx,
        input.targetRoundId,
      );
    },
    {
      isolationLevel:
        Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5_000,
      timeout: 15_000,
    },
  );
}

