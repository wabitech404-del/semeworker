import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  const { id } = await params;

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: "Invalid round ID." }, { status: 400 });
  }

  try {
    const round = await prisma.gameRound.findUnique({
      where: { id },
      include: {
        config: true,
        draws: {
          where: { status: "CONFIRMED" },
          orderBy: { sequence: "asc" },
          select: { sequence: true, number: true, letter: true, drawnAt: true },
        },
        _count: { select: { cards: true } },
        prizeResults: {
          orderBy: { createdAt: "asc" },
          include: {
            prizeRank: { select: { rankOrder: true, name: true } },
            card: {
              select: {
                cardNumber: true,
                numbers: true,
                user: {
                  select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    phoneNumber: true,
                    telegramUsername: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!round) {
      return NextResponse.json({ error: "Round not found." }, { status: 404 });
    }

    const now = Date.now();
    const remainingSalesMs =
      round.status === "PAUSED" && round.pausedFromStatus === "SALES_OPEN"
        ? round.pausedRemainingMs
        : round.status === "SALES_OPEN" && round.salesClosesAt
          ? Math.max(0, round.salesClosesAt.getTime() - now)
          : null;

    const winners = (round.prizeResults ?? []).map((w) => {
      const u = w.card?.user;
      const fullName =
        [u?.firstName, u?.lastName].filter(Boolean).join(" ").trim() ||
        u?.telegramUsername ||
        "Player";

      return {
        id: w.id,
        name: fullName,
        phone: u?.phoneNumber ?? "",
        cardNumber: w.card?.cardNumber ?? 0,
        amount: w.prizeAmount.toString(),
        rankName: w.prizeRank?.name ?? String(w.matchedPattern ?? "WINNER"),
        numbers: w.card?.numbers ?? undefined,
      };
    });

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
        integrityHash: round.integrityHash,
        remainingSalesMs,
        cardCount: round._count.cards,
        config: {
          version: round.config.version,
          cardPrice: round.config.cardPrice.toString(),
          maxCardsPerPlayer: round.config.maxCardsPerPlayer,
          salesDurationSeconds: round.config.salesDurationSeconds,
          drawIntervalMs: round.config.drawIntervalMs,
          maxDrawCount: round.config.maxDrawCount,
          breakDurationSeconds: round.config.breakDurationSeconds,
          prizePoolPercent: round.config.prizePoolPercent.toString(),
        },
        draws: round.draws.map((draw) => ({
          sequence: draw.sequence,
          number: draw.number,
          letter: draw.letter,
          drawnAt: draw.drawnAt,
        })),
        latestDraw: round.draws.at(-1) ?? null,
        winners,
      },
      serverTime: new Date(now).toISOString(),
    });
  } catch (error) {
    console.error("GET round details failed:", error);
    return NextResponse.json(
      { error: "Unable to load round details." },
      { status: 500 },
    );
  }
}