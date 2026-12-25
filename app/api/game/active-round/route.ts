
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const round = await prisma.gameRound.findFirst({
      where: {
        status: {
          in: ["SALES_OPEN", "DRAWING", "PAUSED", "SETTLING"],
        },
      },
      orderBy: {
        roundNumber: "desc",
      },
      include: {
        config: true,
        draws: {
          where: { status: "CONFIRMED" },
          orderBy: { sequence: "asc" },
          select: {
            sequence: true,
            number: true,
            letter: true,
            drawnAt: true,
          },
        },
        _count: {
          select: {
            cards: true,
          },
        },
      },
    });

    if (!round) {
      return NextResponse.json({
        success: true,
        round: null,
      });
    }

    const now = Date.now();

    const remainingSalesMs =
      round.status === "PAUSED" &&
      round.pausedFromStatus === "SALES_OPEN"
        ? round.pausedRemainingMs
        : round.status === "SALES_OPEN" && round.salesClosesAt
          ? Math.max(0, round.salesClosesAt.getTime() - now)
          : null;

    return NextResponse.json({
      success: true,
      round: {
        id: round.id,
        roundNumber: round.roundNumber.toString(),
        status: round.status,
        salesOpensAt: round.salesOpensAt,
        salesClosesAt: round.salesClosesAt,
        drawStartedAt: round.drawStartedAt,
        completedAt: round.completedAt,
        lastConfirmedDraw: round.lastConfirmedDraw,
        remainingSalesMs,
        cardCount: round._count.cards,
        config: {
          cardPrice: round.config.cardPrice.toString(),
          maxCardsPerPlayer: round.config.maxCardsPerPlayer,
          salesDurationSeconds: round.config.salesDurationSeconds,
          drawIntervalMs: round.config.drawIntervalMs,
          maxDrawCount: round.config.maxDrawCount,
        },
        draws: round.draws.map((draw) => ({
          sequence: draw.sequence,
          number: draw.number,
          letter: draw.letter,
          drawnAt: draw.drawnAt,
        })),
        latestDraw: round.draws.at(-1) ?? null,
      },
      serverTime: new Date(now).toISOString(),
    });
  } catch (error) {
    console.error("GET active round failed:", error);

    return NextResponse.json(
      { error: "Unable to load the active round." },
      { status: 500 },
    );
  }
}
