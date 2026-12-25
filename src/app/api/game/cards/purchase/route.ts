import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getCurrentPlayer, slidePlayerSession } from "@/lib/auth/sessions";
import { purchaseCards } from "@/lib/game/card-purchase-service";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const player = await getCurrentPlayer();

    if (!player) {
      return NextResponse.json(
        { error: "Please log in to purchase cards." },
        { status: 401 },
      );
    }

    if (player.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "Your account is not eligible to purchase cards." },
        { status: 403 },
      );
    }

    const idempotencyKey = request.headers.get("idempotency-key");

    if (!idempotencyKey) {
      return NextResponse.json(
        { error: "A valid purchase request key is required." },
        { status: 400 },
      );
    }

    const body: unknown = await request.json();

    if (
      typeof body !== "object" ||
      body === null ||
      !("roundId" in body) ||
      !("cardNumber" in body)
    ) {
      return NextResponse.json(
        { error: "Round ID and card number are required." },
        { status: 400 },
      );
    }

    const { roundId, cardNumber } = body as {
      roundId: unknown;
      cardNumber: unknown;
    };

    if (
      typeof roundId !== "string" ||
      !roundId.trim() ||
      typeof cardNumber !== "number" ||
      !Number.isInteger(cardNumber) ||
      cardNumber < 1
    ) {
      return NextResponse.json(
        { error: "Please provide a valid round ID and card number." },
        { status: 400 },
      );
    }

    const result = await purchaseCards({
      userId: player.id,
      roundId,
      cardNumber,
      idempotencyKey,
    });

    // ✅ Fetch the player's authoritative card list via the relation we
    //    already know exists (gameRound.cards). This avoids depending on
    //    the underlying model name (GameCard / PlayerCard / BingoCard …).
    const roundWithMyCards = await prisma.gameRound.findUnique({
      where: { id: roundId },
      select: {
        cards: {
          where: { userId: player.id },
          select: { cardNumber: true },
          orderBy: { cardNumber: "asc" },
        },
      },
    });

    const myCardNumbers =
      roundWithMyCards?.cards.map((c) => c.cardNumber) ?? [];

    // ✅ Slide the session BEFORE building the response — keeps the cookie
    //    fresh on this activity. Safe no-op when the session is still young.
    await slidePlayerSession();

    return NextResponse.json(
      {
        message: result.alreadyProcessed
          ? "Your card purchase was already processed."
          : `Card #${cardNumber} purchased successfully.`,
        ...result,
        myCardNumbers,
        myCardCount: myCardNumbers.length,
      },
      {
        status: result.alreadyProcessed ? 200 : 201,
      },
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to purchase this card.";

    return NextResponse.json({ error: message }, { status: 400 });
  }
}