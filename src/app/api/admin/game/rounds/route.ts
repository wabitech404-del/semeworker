import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/admin";
import { publishRoundEvent } from "@/lib/game/game-events";
import { createScheduledRound } from "@/lib/game/round-service";



export async function GET(request: NextRequest) {
  const auth = await requireAdmin(["OWNER", "GAME_MANAGER"]);
  if (!auth.ok) return auth.response;

  const rawPage = Number(
    request.nextUrl.searchParams.get("page") ?? 1,
  );
  const rawLimit = Number(
    request.nextUrl.searchParams.get("limit") ?? 20,
  );

  const page = Number.isSafeInteger(rawPage)
    ? Math.max(1, rawPage)
    : 1;

  const limit = Number.isSafeInteger(rawLimit)
    ? Math.min(50, Math.max(1, rawLimit))
    : 20;

  try {
    const [rounds, total] = await Promise.all([
      prisma.gameRound.findMany({
        orderBy: { roundNumber: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          config: true,
          _count: {
            select: {
              cards: true,
              draws: true,
            },
          },
          prizeRankSnapshots: {
            orderBy: { rankOrder: "asc" },
            select: {
              id: true,
              name: true,
              rankOrder: true,
              allocationPct: true,
              carryForwardAmount: true,
            },
          },
        },
      }),
      prisma.gameRound.count(),
    ]);

    return NextResponse.json({
      success: true,
      rounds: rounds.map((round) => ({
        id: round.id,
        roundNumber: round.roundNumber.toString(),
        status: round.status,
        salesOpensAt: round.salesOpensAt,
        salesClosesAt: round.salesClosesAt,
        drawStartedAt: round.drawStartedAt,
        completedAt: round.completedAt,
        lastConfirmedDraw: round.lastConfirmedDraw,
        cardCount: round._count.cards,
        drawCount: round._count.draws,
        config: {
          version: round.config.version,
          cardPrice: round.config.cardPrice.toString(),
          maxCardsPerPlayer: round.config.maxCardsPerPlayer,
          maxCardsPerRound: round.config.maxCardsPerRound,
          salesDurationSeconds:
            round.config.salesDurationSeconds,
          drawIntervalMs: round.config.drawIntervalMs,
          maxDrawCount: round.config.maxDrawCount,
          breakDurationSeconds:
            round.config.breakDurationSeconds,
          prizePoolPercent:
            round.config.prizePoolPercent.toString(),
        },
        prizeRanks: round.prizeRankSnapshots.map((rank) => ({
          id: rank.id,
          name: rank.name,
          rankOrder: rank.rankOrder,
          allocationPct: rank.allocationPct.toString(),
          carryForwardAmount:
            rank.carryForwardAmount.toString(),
        })),
      })),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Admin list rounds failed:", error);

    return NextResponse.json(
      { error: "Unable to load rounds." },
      { status: 500 },
    );
  }
}




export async function POST() {
  const auth = await requireAdmin(["OWNER", "GAME_MANAGER"]);
  if (!auth.ok) return auth.response;

  try {
    const round = await createScheduledRound();

    void publishRoundEvent(
      "ROUND_CREATED",
      round.id,
      round.roundNumber,
    ).catch((error) => {
      console.error("Could not publish ROUND_CREATED:", error);
    });

    return NextResponse.json(
      {
        success: true,
        round: {
          id: round.id,
          roundNumber: round.roundNumber.toString(),
          status: round.status,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "NO_ACTIVE_GAME_CONFIG") {
        return NextResponse.json(
          { error: "There is no active game configuration." },
          { status: 409 },
        );
      }

      if (error.message === "SCHEDULED_ROUND_ALREADY_EXISTS") {
        return NextResponse.json(
          { error: "A scheduled round already exists." },
          { status: 409 },
        );
      }
    }

    console.error("Admin create round failed:", error);

    return NextResponse.json(
      { error: "Unable to create the round." },
      { status: 500 },
    );
  }
}

