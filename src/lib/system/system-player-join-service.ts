import "server-only";
import { randomInt } from "node:crypto";
import { Prisma, RoundStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getSystemPlayerConfig } from "./system-player-config";
import { assignCardsToSystemPlayer } from "./system-card-purchase";

function randomIntInRange(min: number, max: number): number {
  if (max <= min) return min;
  return randomInt(min, max + 1);
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const MAX_ASSIGN_ATTEMPTS = 5;

async function tryAssignBotCards(input: {
  userId: string;
  roundId: string;
  desiredCount: number;
  maxCardsPerRound: number;
}): Promise<number> {
  for (let attempt = 0; attempt < MAX_ASSIGN_ATTEMPTS; attempt++) {
    const taken = await prisma.bingoCard.findMany({
      where: { roundId: input.roundId },
      select: { cardNumber: true },
    });
    const takenSet = new Set(taken.map((c) => c.cardNumber));

    const available: number[] = [];
    for (let n = 1; n <= input.maxCardsPerRound; n++) {
      if (!takenSet.has(n)) available.push(n);
    }
    if (available.length === 0) return 0;

    const cardNumbers = shuffle(available).slice(0, Math.min(input.desiredCount, available.length));

    try {
      const result = await assignCardsToSystemPlayer({
        userId: input.userId,
        roundId: input.roundId,
        cardNumbers,
      });
      return result.created.length;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2034" || error.code === "P2002") {
          continue; // retry with fresh selection
        }
      }
      if (error instanceof Error && error.message.startsWith("CARD_NUMBER_TAKEN")) {
        continue;
      }
      // Any other error means the round moved on — abort this bot.
      throw error;
    }
  }
  return 0;
}

export type SystemJoinResult =
  | { status: "PROCESSED"; botsJoined: number; cardsCreated: number }
  | { status: "SKIPPED_ALREADY_PROCESSED" }
  | { status: "SKIPPED_NOT_READY" }
  | { status: "SKIPPED_TOO_MANY_REAL_PLAYERS"; realPlayerCount: number }
  | { status: "SKIPPED_NOT_SALES_OPEN" }
  | { status: "SKIPPED_DISABLED" };  

export async function tryJoinSystemPlayersToRound(roundId: string): Promise<SystemJoinResult> {
  const config = await getSystemPlayerConfig();

  if (!config.isEnabled) {                     
    return { status: "SKIPPED_DISABLED" };     
  }

  const round = await prisma.gameRound.findUnique({
    where: { id: roundId },
    include: { config: true },
  });
  if (!round) throw new Error("Round not found.");

  if (round.status !== RoundStatus.SALES_OPEN) {
    return { status: "SKIPPED_NOT_SALES_OPEN" };
  }
  if (round.systemJoinProcessedAt) {
    return { status: "SKIPPED_ALREADY_PROCESSED" };
  }
  if (!round.salesOpensAt || !round.salesClosesAt) {
    return { status: "SKIPPED_NOT_READY" };
  }

  const windowMs = round.salesClosesAt.getTime() - round.salesOpensAt.getTime();
  const delayMs = Math.floor(windowMs * (config.joinCheckDelayPercent / 100));
  if (Date.now() < round.salesOpensAt.getTime() + delayMs) {
    return { status: "SKIPPED_NOT_READY" };
  }

  // Count distinct real players (non-system) who already bought a card in this round.
  const realPlayerRows = await prisma.bingoCard.findMany({
    where: { roundId, user: { isSystemPlayer: false } },
    select: { userId: true },
    distinct: ["userId"],
  });
  const realPlayerCount = realPlayerRows.length;

  if (realPlayerCount >= config.minRealPlayersThreshold) {
    await prisma.gameRound.update({
      where: { id: roundId },
      data: { systemJoinProcessedAt: new Date() },
    });
    return { status: "SKIPPED_TOO_MANY_REAL_PLAYERS", realPlayerCount };
  }

  // Available slots check
  const currentCards = await prisma.bingoCard.count({ where: { roundId } });
  const freeSlots = round.config.maxCardsPerRound - currentCards;
  if (freeSlots <= 0) {
    await prisma.gameRound.update({
      where: { id: roundId },
      data: { systemJoinProcessedAt: new Date() },
    });
    return { status: "PROCESSED", botsJoined: 0, cardsCreated: 0 };
  }

  // Get system players
  const bots = await prisma.user.findMany({
    where: { isSystemPlayer: true, status: "ACTIVE" },
    select: { id: true },
  });
  if (bots.length === 0) {
    await prisma.gameRound.update({
      where: { id: roundId },
      data: { systemJoinProcessedAt: new Date() },
    });
    return { status: "PROCESSED", botsJoined: 0, cardsCreated: 0 };
  }

  const desiredBots = Math.min(
    randomIntInRange(config.minPlayersPerRound, config.maxPlayersPerRound),
    bots.length,
  );
  const selectedBots = shuffle(bots).slice(0, desiredBots);

  let botsJoined = 0;
  let cardsCreated = 0;

  for (const bot of selectedBots) {
    if (cardsCreated >= freeSlots) break;

    const desiredCards = Math.min(
      randomIntInRange(config.minCardsPerPlayer, config.maxCardsPerPlayer),
      freeSlots - cardsCreated,
    );
    if (desiredCards <= 0) break;

    try {
      const created = await tryAssignBotCards({
        userId: bot.id,
        roundId,
        desiredCount: desiredCards,
        maxCardsPerRound: round.config.maxCardsPerRound,
      });
      if (created > 0) {
        botsJoined += 1;
        cardsCreated += created;
      }
    } catch (error) {
      // Round closed mid-process or similar — stop gracefully
      if (error instanceof Error && /Sales/.test(error.message)) break;
      console.error(`[system-player-join] Failed for bot ${bot.id}:`, error);
    }
  }

  await prisma.gameRound.update({
    where: { id: roundId },
    data: { systemJoinProcessedAt: new Date() },
  });

  return { status: "PROCESSED", botsJoined, cardsCreated };
}

export async function processAvailableSystemJoins() {
  const rounds = await prisma.gameRound.findMany({
    where: {
      status: RoundStatus.SALES_OPEN,
      systemJoinProcessedAt: null,
    },
    select: { id: true },
  });

  const results: Array<{ roundId: string; result?: SystemJoinResult; error?: string }> = [];

  for (const round of rounds) {
    try {
      const result = await tryJoinSystemPlayersToRound(round.id);
      results.push({ roundId: round.id, result });
    } catch (error) {
      results.push({
        roundId: round.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return results;
}