
import "server-only";

import { prisma } from "@/lib/prisma";
import { DrawStatus, RoundStatus } from "@/generated/prisma/client";
import { createDrawHash } from "@/lib/game/draw-service";

function letterFor(number: number) {
  if (number <= 15) return "B";
  if (number <= 30) return "I";
  if (number <= 45) return "N";
  if (number <= 60) return "G";
  return "O";
}

export async function verifyRoundIntegrity(roundId: string) {
  const round = await prisma.gameRound.findUnique({
    where: { id: roundId },
    include: {
      draws: {
        where: { status: DrawStatus.CONFIRMED },
        orderBy: { sequence: "asc" },
      },
    },
  });

  if (!round) {
    throw new Error("Round not found.");
  }

  const seen = new Set<number>();

  // Must match the initial hash value used by draw-service.ts.
  let previousHash = "GENESIS";

  for (let index = 0; index < round.draws.length; index++) {
    const draw = round.draws[index];

    if (draw.sequence !== index + 1) {
      return {
        valid: false,
        reason: "Draw sequence is not continuous.",
        failedSequence: draw.sequence,
      };
    }

    if (
      !Number.isInteger(draw.number) ||
      draw.number < 1 ||
      draw.number > 75 ||
      seen.has(draw.number)
    ) {
      return {
        valid: false,
        reason: "Invalid or duplicated drawn number.",
        failedSequence: draw.sequence,
      };
    }

    if (draw.letter !== letterFor(draw.number)) {
      return {
        valid: false,
        reason: "Draw letter does not match its number.",
        failedSequence: draw.sequence,
      };
    }

    seen.add(draw.number);

    // Use the exact same hash implementation as draw-service.ts.
    previousHash = createDrawHash({
      previousHash,
      roundId: round.id,
      sequence: draw.sequence,
      number: draw.number,
      drawnAt: draw.drawnAt,
    });
  }

  if (round.lastConfirmedDraw !== round.draws.length) {
    return {
      valid: false,
      reason: "Round draw counter does not match draw history.",
    };
  }

  const storedHash = round.integrityHash ?? "";

  // Allow an empty initial hash only when the round has no draws.
  if (round.draws.length === 0) {
    if (storedHash !== "" && storedHash !== "GENESIS") {
      return {
        valid: false,
        reason: "Round integrity hash is invalid for an empty draw history.",
      };
    }
  } else if (storedHash !== previousHash) {
    return {
      valid: false,
      reason: "Round integrity hash does not match draw history.",
    };
  }

  return {
    valid: true,
    drawCount: round.draws.length,
    integrityHash: previousHash,
  };
}

export async function placeRoundOnIntegrityHold(
  roundId: string,
  reason: string,
) {
  // The reason is currently returned by the caller for logging.
  // The round status change is protected by a row lock.
  void reason;

  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM game_rounds
      WHERE id = ${roundId}::uuid
      FOR UPDATE
    `;

    if (rows.length !== 1) {
      throw new Error("Round not found.");
    }

    return tx.gameRound.update({
      where: { id: roundId },
      data: {
        status: RoundStatus.INTEGRITY_HOLD,
      },
    });
  });
}
