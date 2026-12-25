import "server-only";
import { randomBytes } from "node:crypto";
import {
  Prisma,
  RoundStatus,
  UserStatus,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { generateBingoCard, getCardFingerprint } from "@/lib/game/card-generator";

function fingerprintFromJson(value: Prisma.JsonValue): string {
  if (!Array.isArray(value) || value.length !== 5) {
    throw new Error("An existing card has an invalid stored arrangement.");
  }
  const rows = value.map((row) => {
    if (!Array.isArray(row)) throw new Error("Invalid stored card row.");
    return row.map((cell) => {
      if (typeof cell !== "number") throw new Error("Invalid stored card cell.");
      return cell;
    });
  });
  return rows.map((row) => row.join(",")).join("|");
}

/**
 * Creates free cards for a system player.
 * No wallet is debited, no ledger entry, no FinancialOperation, no promo/referral.
 * Atomic per call — either all requested cards are created or none.
 */
export async function assignCardsToSystemPlayer(input: {
  userId: string;
  roundId: string;
  cardNumbers: number[];
}) {
  if (input.cardNumbers.length === 0) {
    return { created: [] as { id: string; cardNumber: number }[] };
  }

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: input.userId },
      select: { id: true, status: true, isSystemPlayer: true },
    });

    if (!user || !user.isSystemPlayer) {
      throw new Error("Target user is not a system player.");
    }
    if (user.status !== UserStatus.ACTIVE) {
      throw new Error("System player account is not active.");
    }

    const round = await tx.gameRound.findUnique({
      where: { id: input.roundId },
      include: { config: true },
    });

    if (!round) throw new Error("Round not found.");
    if (round.status !== RoundStatus.SALES_OPEN) {
      throw new Error("Sales are not open.");
    }
    if (!round.salesClosesAt || round.salesClosesAt <= new Date()) {
      throw new Error("Sales have closed.");
    }

    const maxCardsPerRound = round.config.maxCardsPerRound;
    for (const n of input.cardNumbers) {
      if (!Number.isInteger(n) || n < 1 || n > maxCardsPerRound) {
        throw new Error(`Card number ${n} is out of range.`);
      }
    }

    const totalCount = await tx.bingoCard.count({
      where: { roundId: round.id },
    });
    if (totalCount + input.cardNumbers.length > maxCardsPerRound) {
      throw new Error("Not enough card slots remain in this round.");
    }

    // Ensure none of the requested numbers is already taken.
    const conflicting = await tx.bingoCard.findFirst({
      where: {
        roundId: round.id,
        cardNumber: { in: input.cardNumbers },
      },
      select: { cardNumber: true },
    });
    if (conflicting) {
      throw new Error(`CARD_NUMBER_TAKEN:${conflicting.cardNumber}`);
    }

    // Ensure unique card layouts within the round.
    const existing = await tx.bingoCard.findMany({
      where: { roundId: round.id },
      select: { numbers: true },
    });
    const usedFingerprints = new Set(existing.map((c) => fingerprintFromJson(c.numbers)));

    const cardPrice = new Prisma.Decimal(round.config.cardPrice);
    const created: { id: string; cardNumber: number }[] = [];

    for (const cardNumber of input.cardNumbers) {
      let generated: ReturnType<typeof generateBingoCard> | null = null;
      for (let attempt = 0; attempt < 100; attempt++) {
        const candidate = generateBingoCard();
        const fp = getCardFingerprint(candidate);
        if (!usedFingerprints.has(fp)) {
          generated = candidate;
          usedFingerprints.add(fp);
          break;
        }
      }
      if (!generated) {
        throw new Error("Unable to generate a unique card layout for a system player.");
      }

      const card = await tx.bingoCard.create({
        data: {
          roundId: round.id,
          userId: user.id,
          cardNumber,
          numbers: generated,
          generationSeed: randomBytes(32).toString("hex"),
          purchasePrice: cardPrice,
          fundedBySystem: true,
        },
        select: { id: true, cardNumber: true },
      });
      created.push(card);
    }

    return { created };
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    maxWait: 5000,
    timeout: 15000,
  });
}