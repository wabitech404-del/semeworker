import "server-only";

import { createHash, randomInt } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { evaluateRoundPrizeEligibilityInTransaction } from "@/lib/game/prize-round-service";
import { prisma } from "@/lib/prisma";

const MAX_TRANSACTION_RETRIES = 3;

// --- Stop-rule tuning (must match the player game page) ---
const EARLY_STOP_WINNER_THRESHOLD = 3; // 3+ distinct winning cards => stop early
const EARLY_STOP_MIN_DRAWS = 17;       // never stop before this many draws

type DrawEvent = {
  roundId: string;
  roundNumber: string;
  sequence: number;
  number: number;
  letter: string;
  drawnAt: string;
  integrityHash: string;
  roundStatus: "DRAWING" | "SETTLING";
};

export type DrawResult =
  | { kind: "DRAWN"; event: DrawEvent }
  | { kind: "INTEGRITY_HOLD"; reason: string }
  | { kind: "SETTLING"; reason: string }
  | { kind: "NOT_DUE"; nextDrawAt: string }
  | { kind: "ROUND_NOT_DRAWING" }
  | { kind: "ROUND_NOT_FOUND" };

function getBingoLetter(number: number): string {
  if (number < 1 || number > 75) {
    throw new Error("Bingo number must be between 1 and 75.");
  }
  if (number <= 15) return "B";
  if (number <= 30) return "I";
  if (number <= 45) return "N";
  if (number <= 60) return "G";
  return "O";
}

function getBingoColumnIndex(number: number): number {
  return Math.floor((number - 1) / 15);
}

export function createDrawHash(input: {
  previousHash: string;
  roundId: string;
  sequence: number;
  number: number;
  drawnAt: Date;
}): string {
  const payload = [
    input.previousHash,
    input.roundId,
    input.sequence,
    input.number,
    input.drawnAt.toISOString(),
  ].join("|");

  return createHash("sha256").update(payload).digest("hex");
}

function isSerializationConflict(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2034"
  );
}

export async function drawNextNumber(roundId: string): Promise<DrawResult> {
  for (let attempt = 1; attempt <= MAX_TRANSACTION_RETRIES; attempt++) {
    try {
      return await prisma.$transaction(
        async (tx): Promise<DrawResult> => {
          const lockedRounds = await tx.$queryRaw<{ id: string }[]>`
            SELECT id
            FROM game_rounds
            WHERE id = ${roundId}::uuid
            FOR UPDATE
          `;

          if (lockedRounds.length === 0) {
            return { kind: "ROUND_NOT_FOUND" };
          }

          const round = await tx.gameRound.findUnique({
            where: { id: roundId },
            include: {
              config: true,
              draws: {
                where: { status: "CONFIRMED" },
                orderBy: { sequence: "asc" },
              },
            },
          });

          if (!round) return { kind: "ROUND_NOT_FOUND" };
          if (round.status !== "DRAWING") return { kind: "ROUND_NOT_DRAWING" };

          const confirmedDraws = round.draws;
          const actualCount = confirmedDraws.length;

          const hasSequenceGap = confirmedDraws.some(
            (draw, index) => draw.sequence !== index + 1,
          );

          const hasInvalidNumber = confirmedDraws.some(
            (draw) =>
              draw.number < 1 ||
              draw.number > 75 ||
              draw.letter !== getBingoLetter(draw.number),
          );

          if (
            actualCount !== round.lastConfirmedDraw ||
            hasSequenceGap ||
            hasInvalidNumber
          ) {
            await tx.gameRound.update({
              where: { id: roundId },
              data: { status: "INTEGRITY_HOLD" },
            });
            return {
              kind: "INTEGRITY_HOLD",
              reason:
                "The saved draw history does not match the round counter or contains invalid data.",
            };
          }

          const maxDrawCount = round.config.maxDrawCount;

          if (
            !Number.isInteger(maxDrawCount) ||
            maxDrawCount < 1 ||
            maxDrawCount > 75
          ) {
            await tx.gameRound.update({
              where: { id: roundId },
              data: { status: "INTEGRITY_HOLD" },
            });
            return {
              kind: "INTEGRITY_HOLD",
              reason: "The configured maximum draw count is invalid.",
            };
          }

          

          const drawIntervalMs = round.config.drawIntervalMs;

          if (!Number.isInteger(drawIntervalMs) || drawIntervalMs < 0) {
            await tx.gameRound.update({
              where: { id: roundId },
              data: { status: "INTEGRITY_HOLD" },
            });
            return {
              kind: "INTEGRITY_HOLD",
              reason: "The configured draw interval is invalid.",
            };
          }

          const lastDraw = confirmedDraws.at(-1);
          const now = new Date();

          if (lastDraw) {
            const nextDrawAt = new Date(
              lastDraw.drawnAt.getTime() + drawIntervalMs,
            );
            if (now.getTime() < nextDrawAt.getTime()) {
              return {
                kind: "NOT_DUE",
                nextDrawAt: nextDrawAt.toISOString(),
              };
            }
          }

          const alreadyDrawn = new Set(
            confirmedDraws.map((draw) => draw.number),
          );

          const availableNumbers = Array.from(
            { length: 75 },
            (_, index) => index + 1,
          ).filter((number) => !alreadyDrawn.has(number));

          if (availableNumbers.length === 0) {
            await tx.gameRound.update({
              where: { id: roundId },
              data: { status: "INTEGRITY_HOLD" },
            });
            return {
              kind: "INTEGRITY_HOLD",
              reason: "No numbers remain, but the round has not settled.",
            };
          }

          // Column balancing logic (unchanged)
          const columnCounts = [0, 0, 0, 0, 0];
          for (const draw of confirmedDraws) {
            columnCounts[getBingoColumnIndex(draw.number)]++;
          }

          const availableColumns = [0, 1, 2, 3, 4].filter((columnIndex) =>
            availableNumbers.some(
              (number) => getBingoColumnIndex(number) === columnIndex,
            ),
          );

          const minimumColumnCount = Math.min(
            ...availableColumns.map((c) => columnCounts[c]),
          );

          const leastUsedColumns = availableColumns.filter(
            (c) => columnCounts[c] === minimumColumnCount,
          );

          const selectedColumn =
            leastUsedColumns[randomInt(leastUsedColumns.length)];

          const columnNumbers = availableNumbers.filter(
            (number) => getBingoColumnIndex(number) === selectedColumn,
          );

          const selectedNumber =
            columnNumbers[randomInt(columnNumbers.length)];

          const sequence = actualCount + 1;
          const drawnAt = new Date();

          const previousHash = round.integrityHash ?? "GENESIS";

          const integrityHash = createDrawHash({
            previousHash,
            roundId,
            sequence,
            number: selectedNumber,
            drawnAt,
          });

          await tx.drawnNumber.create({
            data: {
              roundId,
              sequence,
              number: selectedNumber,
              letter: getBingoLetter(selectedNumber),
              status: "CONFIRMED",
              drawnAt,
            },
          });

          // Evaluate winners after this draw.
const eligibility =
  await evaluateRoundPrizeEligibilityInTransaction(tx, roundId);

const winnerCards = eligibility.eligibleCardCount;

const MULTI_WINNER_THRESHOLD = 3; // 3 or more winners => stop early

const shouldStopBeforeMax =
  winnerCards >= MULTI_WINNER_THRESHOLD && sequence < maxDrawCount;

const shouldStopAtOrAfterMax =
  sequence >= maxDrawCount && winnerCards >= 1;

const nextStatus =
  shouldStopBeforeMax || shouldStopAtOrAfterMax ? "SETTLING" : "DRAWING";

await tx.gameRound.update({
  where: { id: roundId },
  data: {
    lastConfirmedDraw: sequence,
    integrityHash,
    status: nextStatus,
  },
});

          return {
            kind: "DRAWN",
            event: {
              roundId: round.id,
              roundNumber: round.roundNumber.toString(),
              sequence,
              number: selectedNumber,
              letter: getBingoLetter(selectedNumber),
              drawnAt: drawnAt.toISOString(),
              integrityHash,
              roundStatus: nextStatus,
            },
          };
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          maxWait: 5000,
          timeout: 10000,
        },
      );
    } catch (error) {
      if (
        isSerializationConflict(error) &&
        attempt < MAX_TRANSACTION_RETRIES
      ) {
        continue;
      }
      throw error;
    }
  }

  throw new Error("Unable to draw the next number after retries.");
}