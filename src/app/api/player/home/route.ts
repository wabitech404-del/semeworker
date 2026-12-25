import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentPlayer, slidePlayerSession } from "@/lib/auth/sessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const sessionPlayer = await getCurrentPlayer();

    if (!sessionPlayer) {
      return NextResponse.json(
        { success: false, error: "Player login required." },
        { status: 401 },
      );
    }

    const player = await prisma.user.findUnique({
      where: { id: sessionPlayer.id },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        telegramUsername: true,
        phoneNumber: true,
        preferredLanguage: true,
        status: true,
        wallets: {
          select: {
            type: true,
            balance: true,
            reservedAmount: true,
            currency: true,
            status: true,
          },
        },
      },
    });

    if (!player || player.status !== "ACTIVE") {
      return NextResponse.json(
        { success: false, error: "Your player account is unavailable." },
        { status: 403 },
      );
    }

    const [round, recentTransactions] = await Promise.all([
      prisma.gameRound.findFirst({
        where: {
          status: {
            in: ["SALES_OPEN", "DRAWING", "PAUSED", "SETTLING"],
          },
        },
        orderBy: { roundNumber: "desc" },
        include: {
          config: {
            select: {
              cardPrice: true,
              maxCardsPerPlayer: true,
              maxCardsPerRound: true,
              prizePoolPercent: true,
              salesDurationSeconds: true,
              drawIntervalMs: true,
            },
          },
          cards: {
            select: {
              cardNumber: true,
              userId: true,
            },
          },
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
          _count: { select: { cards: true } },
          receivedCarryForwards: {
            where: { status: "ASSIGNED" },
            select: { amount: true },
          },
        },
      }),

      prisma.walletTransaction.findMany({
        where: { wallet: { userId: player.id } },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          type: true,
          amount: true,
          description: true,
          createdAt: true,
          wallet: { select: { type: true } },
        },
      }),
    ]);

    const playWallet = player.wallets.find((w) => w.type === "PLAY");
    const mainWallet = player.wallets.find((w) => w.type === "MAIN");

    let roundData = null;

    if (round) {
      const cardCount = round._count.cards;
      const cardPrice = Number(round.config.cardPrice);
      const salesTotal = cardCount * cardPrice;
      const prizePoolPercent = Number(round.config.prizePoolPercent);
      const calculatedPrizePool = (salesTotal * prizePoolPercent) / 100;

      const carryForwardAmount = round.receivedCarryForwards.reduce(
        (total, item) => total + Number(item.amount),
        0,
      );

      const estimatedPrizePool =
        Math.round((calculatedPrizePool + carryForwardAmount) * 100) / 100;

      const latestDraw = round.draws.at(-1) ?? null;
      const now = Date.now();

      const remainingSalesMs =
        round.status === "PAUSED" && round.pausedFromStatus === "SALES_OPEN"
          ? round.pausedRemainingMs
          : round.status === "SALES_OPEN" && round.salesClosesAt
            ? Math.max(0, round.salesClosesAt.getTime() - now)
            : null;

      const soldCardNumbers = round.cards.map((c) => c.cardNumber);
      const myCardNumbers = round.cards
        .filter((c) => c.userId === player.id)
        .map((c) => c.cardNumber)
        .sort((a, b) => a - b);

      roundData = {
        id: round.id,
        roundNumber: round.roundNumber.toString(),
        status: round.status,
        salesOpensAt: round.salesOpensAt,
        salesClosesAt: round.salesClosesAt,
        drawStartedAt: round.drawStartedAt,
        completedAt: round.completedAt,
        remainingSalesMs,
        cardCount,
        cardPrice: cardPrice.toFixed(2),
        prizePoolPercent: prizePoolPercent.toFixed(2),
        salesTotal: salesTotal.toFixed(2),
        carryForwardAmount: carryForwardAmount.toFixed(2),
        estimatedPrizePool: estimatedPrizePool.toFixed(2),
        latestDraw,
        draws: round.draws,
        maxCardsPerPlayer: round.config.maxCardsPerPlayer,
        maxCardsPerRound: round.config.maxCardsPerRound,
        soldCardNumbers,
        myCardNumbers,
        myCardCount: myCardNumbers.length,
        drawIntervalMs: round.config.drawIntervalMs,
      };
    }

    const response = NextResponse.json({
      success: true,
      player: {
        id: player.id,
        firstName: player.firstName,
        lastName: player.lastName,
        telegramUsername: player.telegramUsername,
        phoneNumber: player.phoneNumber,
        preferredLanguage: player.preferredLanguage,
      },
      wallets: {
        play: {
          balance: playWallet?.balance.toFixed(2) ?? "0.00",
          currency: playWallet?.currency ?? "ETB",
          status: playWallet?.status ?? "CLOSED",
        },
        main: {
          balance: mainWallet?.balance.toFixed(2) ?? "0.00",
          currency: mainWallet?.currency ?? "ETB",
          status: mainWallet?.status ?? "CLOSED",
        },
      },
      round: roundData,
      recentTransactions: recentTransactions.map((tx) => ({
        id: tx.id,
        type: tx.type,
        amount: tx.amount.toFixed(2),
        description: tx.description,
        walletType: tx.wallet.type,
        createdAt: tx.createdAt,
      })),
      serverTime: new Date().toISOString(),
    });

    // Prevent any cache from serving stale sold-card data
    response.headers.set("Cache-Control", "no-store, max-age=0");

    try {
      await slidePlayerSession();
    } catch (err) {
      console.error("slidePlayerSession failed:", err);
    }

    return response;
  } catch (error) {
    console.error("GET player home failed:", error);

    return NextResponse.json(
      { success: false, error: "Unable to load your home dashboard." },
      { status: 500 },
    );
  }
}