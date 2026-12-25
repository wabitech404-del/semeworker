
import "server-only";

import { RoundStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { controlRound } from "@/lib/game/round-control-service";
import { processDrawingRound } from "@/lib/game/draw-worker";
import { processRoundPrizes } from "@/lib/game/prize-orchestration-service";

export async function processAvailableSalesClosures() {
  const now = new Date();

  const rounds = await prisma.gameRound.findMany({
    where: {
      status: RoundStatus.SALES_OPEN,
    },
    select: {
      id: true,
      salesClosesAt: true,
      config: {
        select: {
          maxCardsPerRound: true,
        },
      },
      _count: {
        select: {
          cards: true,
        },
      },
    },
    orderBy: {
      createdAt: "asc",
    },
    take: 20,
  });

  const results = [];

  for (const round of rounds) {
    const deadlineReached =
      round.salesClosesAt !== null &&
      round.salesClosesAt <= now;

    const cardLimitReached =
      round._count.cards >= round.config.maxCardsPerRound;

    if (!deadlineReached && !cardLimitReached) {
      continue;
    }

    try {
      const result = await controlRound(round.id, "CLOSE_SALES");

      results.push({
        roundId: round.id,
        reason: deadlineReached
          ? "SALES_DEADLINE_REACHED"
          : "CARD_LIMIT_REACHED",
        result,
      });
    } catch (error) {
      results.push({
        roundId: round.id,
        error:
          error instanceof Error
            ? error.message
            : "Unknown sales-closing error",
      });
    }
  }

  return results;
}

export async function processAvailableDrawingRounds() {
  const rounds = await prisma.gameRound.findMany({
    where: {
      status: RoundStatus.DRAWING,
    },
    select: {
      id: true,
    },
    orderBy: {
      createdAt: "asc",
    },
    take: 20,
  });

  const results = [];

  for (const round of rounds) {
    try {
      const result = await processDrawingRound(round.id);
      results.push({ roundId: round.id, result });
    } catch (error) {
      results.push({
        roundId: round.id,
        error:
          error instanceof Error
            ? error.message
            : "Unknown worker error",
      });
    }
  }

  return results;
}
export async function processAvailableSettlements() {
  const rounds = await prisma.gameRound.findMany({
    where: {
      status: RoundStatus.SETTLING,
    },
    select: {
      id: true,
    },
    orderBy: {
      createdAt: "asc",
    },
    take: 20,
  });

  const results = [];

  for (const round of rounds) {
    try {
      const result = await processRoundPrizes({
        roundId: round.id,
      });

      results.push({
        roundId: round.id,
        result,
      });
    } catch (error) {
      results.push({
        roundId: round.id,
        error:
          error instanceof Error
            ? error.message
            : "Unknown settlement error",
      });
    }
  }

  return results;
}
