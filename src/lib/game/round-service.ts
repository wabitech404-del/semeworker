
import "server-only";

import {
  Prisma,
  RoundStatus,
} from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { controlRound } from "@/lib/game/round-control-service";

/**
 * Creates one scheduled round using the currently active configuration.
 *
 * The advisory lock prevents concurrent workers/admin requests from
 * allocating the same next round number or creating duplicate scheduled rounds.
 */
export async function createScheduledRound() {
  return prisma.$transaction(
    async (tx) => {
      // Serialize round creation across all application instances.
      await tx.$executeRaw`
        SELECT pg_advisory_xact_lock(
          hashtext('tenkir-bingo-round-creation')::bigint
        )
      `;

      const existingScheduledRound = await tx.gameRound.findFirst({
        where: {
          status: RoundStatus.SCHEDULED,
        },
        select: {
          id: true,
          roundNumber: true,
        },
      });

      if (existingScheduledRound) {
        throw new Error("SCHEDULED_ROUND_ALREADY_EXISTS");
      }

      const activeConfig = await tx.gameConfigVersion.findFirst({
        where: { isActive: true },
        orderBy: { version: "desc" },
      });

      if (!activeConfig) {
        throw new Error("NO_ACTIVE_GAME_CONFIG");
      }

      const latest = await tx.gameRound.findFirst({
        orderBy: { roundNumber: "desc" },
        select: { roundNumber: true },
      });

      const roundNumber =
        (latest?.roundNumber ?? BigInt(0)) + BigInt(1);

      return tx.gameRound.create({
        data: {
          roundNumber,
          configVersionId: activeConfig.id,
          status: RoundStatus.SCHEDULED,
        },
      });
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5000,
      timeout: 15000,
    },
  );
}

/**
 * Opens sales through the canonical round-control service.
 * Prize snapshots are created atomically by controlRound().
 */
export async function openRoundSales(roundId: string) {
  const result = await controlRound(roundId, "OPEN_SALES");

  if (!result.ok) {
    if (result.reason === "NOT_FOUND") {
      throw new Error("ROUND_NOT_FOUND");
    }

    throw new Error(`ROUND_OPEN_FAILED:${result.reason}`);
  }

  return result.round;
}

/**
 * Closes sales immediately, even when the countdown has not expired.
 * This is the required behavior for both manual closure and ticket-cap closure.
 */
export async function closeRoundSales(roundId: string) {
  const result = await controlRound(roundId, "CLOSE_SALES");

  if (!result.ok) {
    if (result.reason === "NOT_FOUND") {
      throw new Error("ROUND_NOT_FOUND");
    }

    throw new Error(`ROUND_CLOSE_FAILED:${result.reason}`);
  }

  return result.round;
}

/**
 * Pauses sales or drawing while preserving the correct resume state.
 */
export async function pauseRound(roundId: string) {
  const result = await controlRound(roundId, "PAUSE");

  if (!result.ok) {
    if (result.reason === "NOT_FOUND") {
      throw new Error("ROUND_NOT_FOUND");
    }

    throw new Error(`ROUND_PAUSE_FAILED:${result.reason}`);
  }

  return result.round;
}

/**
 * Resumes a paused round through the canonical round-control service.
 */
export async function resumeRound(roundId: string) {
  const result = await controlRound(roundId, "RESUME");

  if (!result.ok) {
    if (result.reason === "NOT_FOUND") {
      throw new Error("ROUND_NOT_FOUND");
    }

    throw new Error(`ROUND_RESUME_FAILED:${result.reason}`);
  }

  return result.round;
}


/**
 * Processes the next-round lifecycle.
 *
 * - Opens an admin-scheduled round after the previous round's break.
 * - Creates a new automatic round only when Owner automation is enabled.
 * - Never opens a round while another round is active.
 */
export async function processNextRound() {
  const decision = await prisma.$transaction(
    async (tx) => {
      // Serialize scheduler decisions across worker instances.
      await tx.$executeRaw`
        SELECT pg_advisory_xact_lock(
          hashtext('tenkir-bingo-round-creation')::bigint
        )
      `;

      // Never start another round while one is active.
      const activeRound = await tx.gameRound.findFirst({
        where: {
          status: {
            in: [
              RoundStatus.SALES_OPEN,
              RoundStatus.DRAWING,
              RoundStatus.SETTLING,
              RoundStatus.PAUSED,
            ],
          },
        },
        select: { id: true },
      });

      if (activeRound) {
        return { kind: "WAIT_ACTIVE" as const };
      }

      const latestRound = await tx.gameRound.findFirst({
        orderBy: { roundNumber: "desc" },
        select: {
          id: true,
          roundNumber: true,
          status: true,
          completedAt: true,
          config: {
            select: {
              breakDurationSeconds: true,
            },
          },
        },
      });

      // An admin has already scheduled the next round.
      if (latestRound?.status === RoundStatus.SCHEDULED) {
        const previousRound = await tx.gameRound.findFirst({
          where: {
            roundNumber: {
              lt: latestRound.roundNumber,
            },
          },
          orderBy: { roundNumber: "desc" },
          select: {
            status: true,
            completedAt: true,
            config: {
              select: {
                breakDurationSeconds: true,
              },
            },
          },
        });

        // First round: no previous round to wait for.
        if (!previousRound) {
          return {
            kind: "OPEN" as const,
            roundId: latestRound.id,
          };
        }

        if (
          previousRound.status !== RoundStatus.COMPLETED ||
          !previousRound.completedAt
        ) {
          return { kind: "WAIT_PREVIOUS" as const };
        }

        const opensAt =
          previousRound.completedAt.getTime() +
          previousRound.config.breakDurationSeconds * 1000;

        if (Date.now() < opensAt) {
          return {
            kind: "WAIT_BREAK" as const,
            opensAt: new Date(opensAt),
          };
        }

        return {
          kind: "OPEN" as const,
          roundId: latestRound.id,
        };
      }

      // Automatic creation is only for future rounds.
      if (
        latestRound &&
        latestRound.status !== RoundStatus.COMPLETED
      ) {
        return { kind: "WAIT_STATUS" as const };
      }

      const automation = await tx.gameAutomationControl.findUnique({
        where: { id: "global" },
        select: { isEnabled: true },
      });

      if (!automation?.isEnabled) {
        return { kind: "WAIT_DISABLED" as const };
      }

      // Respect the previous completed round's configured break.
      if (latestRound) {
        if (!latestRound.completedAt) {
          return { kind: "WAIT_PREVIOUS" as const };
        }

        const opensAt =
          latestRound.completedAt.getTime() +
          latestRound.config.breakDurationSeconds * 1000;

        if (Date.now() < opensAt) {
          return {
            kind: "WAIT_BREAK" as const,
            opensAt: new Date(opensAt),
          };
        }
      }

      const activeConfig = await tx.gameConfigVersion.findFirst({
        where: { isActive: true },
        orderBy: { version: "desc" },
        select: { id: true },
      });

      if (!activeConfig) {
        throw new Error("NO_ACTIVE_GAME_CONFIG");
      }

      const roundNumber =
        (latestRound?.roundNumber ?? BigInt(0)) + BigInt(1);

      const created = await tx.gameRound.create({
        data: {
          roundNumber,
          configVersionId: activeConfig.id,
          status: RoundStatus.SCHEDULED,
        },
        select: { id: true },
      });

      return {
        kind: "OPEN" as const,
        roundId: created.id,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5000,
      timeout: 15000,
    },
  );

  if (decision.kind !== "OPEN") {
    return decision;
  }

  // Use the existing canonical opening service.
  // This creates prize snapshots and assigns carry-forward.
  const round = await openRoundSales(decision.roundId);

  return {
    kind: "OPENED" as const,
    round,
  };
}
