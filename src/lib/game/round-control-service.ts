
import "server-only";

import {
  Prisma,
  RoundStatus,
} from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { createRoundPrizeSnapshotInTransaction } from "@/lib/game/prize-snapshot-service";
import { assignCarryForwardToRoundInTransaction } from "@/lib/game/carry-forward-service";

type RoundControlAction =
  | "OPEN_SALES"
  | "CLOSE_SALES"
  | "PAUSE"
  | "RESUME";

export async function controlRound(
  roundId: string,
  action: RoundControlAction,
) {
  if (!roundId.trim()) {
    return { ok: false as const, reason: "INVALID_ROUND_ID" };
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
        return { ok: false as const, reason: "NOT_FOUND" };
      }

      const round = await tx.gameRound.findUnique({
        where: { id: roundId },
        include: { config: true },
      });

      if (!round) {
        return { ok: false as const, reason: "NOT_FOUND" };
      }

      const now = new Date();

      if (action === "OPEN_SALES") {
        if (round.status !== RoundStatus.SCHEDULED) {
          return { ok: false as const, reason: "INVALID_STATUS" };
        }

        if (
          !Number.isSafeInteger(round.config.salesDurationSeconds) ||
          round.config.salesDurationSeconds <= 0
        ) {
          throw new Error("INVALID_SALES_DURATION");
        }

        // Snapshot creation and sales opening share this transaction.
        // If snapshot creation fails, sales cannot open.
        await createRoundPrizeSnapshotInTransaction(tx, roundId);

        // Assign matching pending carry-forwards to the newly created
        // rank snapshots before sales open. Both operations share this
        // transaction, so a failure rolls back the entire opening.
        
          await assignCarryForwardToRoundInTransaction(tx, roundId);
          
        const salesClosesAt = new Date(
          now.getTime() + round.config.salesDurationSeconds * 1000,
        );

        const updated = await tx.gameRound.update({
          where: { id: roundId },
          data: {
            status: RoundStatus.SALES_OPEN,
            salesOpensAt: now,
            salesClosesAt,
            drawStartedAt: null,
            pausedFromStatus: null,
            pausedAt: null,
            pausedRemainingMs: null,
          },
        });

        return { ok: true as const, action, round: updated };
      }

      if (action === "CLOSE_SALES") {
        if (round.status !== RoundStatus.SALES_OPEN) {
          return { ok: false as const, reason: "INVALID_STATUS" };
        }

        const updated = await tx.gameRound.update({
          where: { id: roundId },
          data: {
            status: RoundStatus.DRAWING,
            drawStartedAt: now,
            pausedFromStatus: null,
            pausedAt: null,
            pausedRemainingMs: null,
          },
        });

        return { ok: true as const, action, round: updated };
      }

      if (action === "PAUSE") {
        if (
          round.status !== RoundStatus.SALES_OPEN &&
          round.status !== RoundStatus.DRAWING
        ) {
          return { ok: false as const, reason: "INVALID_STATUS" };
        }

        if (
          round.status === RoundStatus.SALES_OPEN &&
          !round.salesClosesAt
        ) {
          throw new Error("SALES_COUNTDOWN_MISSING");
        }

        const remainingMs =
          round.status === RoundStatus.SALES_OPEN
            ? Math.max(
                0,
                round.salesClosesAt!.getTime() - now.getTime(),
              )
            : null;

        const updated = await tx.gameRound.update({
          where: { id: roundId },
          data: {
            status: RoundStatus.PAUSED,
            pausedFromStatus: round.status,
            pausedAt: now,
            pausedRemainingMs: remainingMs,
          },
        });

        return { ok: true as const, action, round: updated };
      }

      if (action === "RESUME") {
        if (
          round.status !== RoundStatus.PAUSED ||
          !round.pausedFromStatus
        ) {
          return { ok: false as const, reason: "INVALID_STATUS" };
        }

        const previousStatus = round.pausedFromStatus;

        if (
          previousStatus === RoundStatus.SALES_OPEN &&
          (
            round.pausedRemainingMs === null ||
            !Number.isSafeInteger(round.pausedRemainingMs) ||
            round.pausedRemainingMs < 0
          )
        ) {
          throw new Error("PAUSED_SALES_COUNTDOWN_INVALID");
        }

        const updated = await tx.gameRound.update({
          where: { id: roundId },
          data: {
            status: previousStatus,
            salesClosesAt:
              previousStatus === RoundStatus.SALES_OPEN
                ? new Date(
                    now.getTime() + round.pausedRemainingMs!,
                  )
                : round.salesClosesAt,
            pausedFromStatus: null,
            pausedAt: null,
            pausedRemainingMs: null,
          },
        });

        return { ok: true as const, action, round: updated };
      }

      return { ok: false as const, reason: "INVALID_ACTION" };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5000,
      timeout: 15000,
    },
  );
}
