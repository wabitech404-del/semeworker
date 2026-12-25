
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentPlayer } from "@/lib/auth/sessions";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const player = await getCurrentPlayer();

  if (!player) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 },
    );
  }

  const searchParams = request.nextUrl.searchParams;
  const roundId = searchParams.get("roundId");

  const page = Math.max(
    1,
    Number(searchParams.get("page") ?? 1) || 1,
  );

  const limit = Math.min(
    50,
    Math.max(
      1,
      Number(searchParams.get("limit") ?? 20) || 20,
    ),
  );

  if (
    roundId &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      roundId,
    )
  ) {
    return NextResponse.json(
      { error: "Invalid round ID." },
      { status: 400 },
    );
  }

  try {
    const where = {
      userId: player.id,
      ...(roundId ? { roundId } : {}),
    };

    // 1. Retrieve the player's cards.
    const [cards, total] = await Promise.all([
      prisma.bingoCard.findMany({
        where,
        orderBy: [
          { purchasedAt: "desc" },
          { cardNumber: "asc" },
        ],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          roundId: true,
          cardNumber: true,
          numbers: true,
          generationSeed: true,
          status: true,
          purchasePrice: true,
          purchasedAt: true,
        },
      }),

      prisma.bingoCard.count({ where }),
    ]);

    // Avoid unnecessary queries when the player has no cards.
    if (cards.length === 0) {
      return NextResponse.json({
        success: true,
        cards: [],
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      });
    }

    const cardIds = cards.map((card) => card.id);

    const roundIds = [
      ...new Set(cards.map((card) => card.roundId)),
    ];

    // 2. Retrieve associated rounds, funding, and prizes.
    const [rounds, fundingRecords, prizeRecords] =
      await Promise.all([
        prisma.gameRound.findMany({
          where: {
            id: { in: roundIds },
          },
          select: {
            id: true,
            roundNumber: true,
            status: true,
            lastConfirmedDraw: true,
            integrityHash: true,
          },
        }),

        prisma.cardFunding.findMany({
          where: {
            cardId: { in: cardIds },
          },
          select: {
            cardId: true,
            walletType: true,
            amount: true,
            createdAt: true,
          },
          orderBy: {
            createdAt: "asc",
          },
        }),

        prisma.prizeResult.findMany({
          where: {
            cardId: { in: cardIds },
          },
          select: {
            id: true,
            cardId: true,
            prizeRankId: true,
            matchedPattern: true,
            prizeAmount: true,
            paidAt: true,
            createdAt: true,
          },
          orderBy: {
            createdAt: "desc",
          },
        }),
      ]);

    // 3. Build lookup maps for efficient response formatting.
    const roundMap = new Map(
      rounds.map((round) => [round.id, round]),
    );

    const fundingMap = new Map<
      string,
      typeof fundingRecords
    >();

    for (const funding of fundingRecords) {
      const existing = fundingMap.get(funding.cardId) ?? [];
      existing.push(funding);
      fundingMap.set(funding.cardId, existing);
    }

    const prizeMap = new Map<
      string,
      typeof prizeRecords
    >();

    for (const prize of prizeRecords) {
      const existing = prizeMap.get(prize.cardId) ?? [];
      existing.push(prize);
      prizeMap.set(prize.cardId, existing);
    }

    // 4. Return only the authenticated player's cards.
    const formattedCards = cards.map((card) => {
      const round = roundMap.get(card.roundId);

      return {
        id: card.id,
        roundId: card.roundId,

        roundNumber: round
          ? round.roundNumber.toString()
          : null,

        roundStatus: round?.status ?? null,

        lastConfirmedDraw:
          round?.lastConfirmedDraw ?? 0,

        cardNumber: card.cardNumber,
        numbers: card.numbers,
        generationSeed: card.generationSeed,

        status: card.status,
        purchasePrice: card.purchasePrice.toString(),
        purchasedAt: card.purchasedAt,

        funding: (fundingMap.get(card.id) ?? []).map(
          (item) => ({
            walletType: item.walletType,
            amount: item.amount.toString(),
            createdAt: item.createdAt,
          }),
        ),

        prizes: (prizeMap.get(card.id) ?? []).map(
          (prize) => ({
            id: prize.id,
            prizeRankId: prize.prizeRankId,
            matchedPattern: prize.matchedPattern,
            prizeAmount: prize.prizeAmount.toString(),
            paidAt: prize.paidAt,
            createdAt: prize.createdAt,
          }),
        ),
      };
    });

    return NextResponse.json({
      success: true,
      cards: formattedCards,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("GET player cards failed:", error);

    return NextResponse.json(
      { error: "Unable to load your cards." },
      { status: 500 },
    );
  }
}
