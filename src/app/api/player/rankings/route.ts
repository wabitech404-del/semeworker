import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentPlayer } from "@/lib/auth/sessions";
import { getLeaderboard, type LeaderboardPeriod } from "@/lib/game/leaderboard-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_PERIODS: LeaderboardPeriod[] = ["TODAY", "WEEK", "MONTH", "ALL_TIME"];

function isLeaderboardPeriod(value: string | null): value is LeaderboardPeriod {
  return VALID_PERIODS.includes(value as LeaderboardPeriod);
}

function serializeDecimal(value: Prisma.Decimal) {
  return value.toFixed(2);
}

export async function GET(request: NextRequest) {
  try {
    const player = await getCurrentPlayer();
    if (!player) {
      return NextResponse.json({ error: "Player authentication required." }, { status: 401 });
    }

    const requestedPeriod = request.nextUrl.searchParams.get("period") ?? "TODAY";
    if (!isLeaderboardPeriod(requestedPeriod)) {
      return NextResponse.json({ error: "Invalid leaderboard period." }, { status: 400 });
    }

    const period = requestedPeriod;
    const now = new Date();
    const leaderboard = await getLeaderboard({ period, limit: 50, now });

    // Load every saved leaderboard entry so the player's actual position is known,
    // including players outside the displayed top 50.
    const allEntries = await prisma.leaderboardEntry.findMany({
      where: { periodType: period, periodStart: leaderboard.periodStart },
      orderBy: [
        { totalPrizeAmount: "desc" },
        { winningCardCount: "desc" },
        { userId: "asc" },
      ],
      select: { userId: true, totalPrizeAmount: true, winningCardCount: true },
    });

    let playerRank: number | null = null;
    let previousAmount: Prisma.Decimal | null = null;
    let previousCardCount: number | null = null;
    let currentRank = 0;

    const playerEntry = allEntries.find((entry) => entry.userId === player.id);
    allEntries.forEach((entry, index) => {
      const isTie = previousAmount !== null &&
        previousAmount.equals(entry.totalPrizeAmount) &&
        previousCardCount === entry.winningCardCount;
      if (!isTie) currentRank = index + 1;
      if (entry.userId === player.id) playerRank = currentRank;
      previousAmount = entry.totalPrizeAmount;
      previousCardCount = entry.winningCardCount;
    });

    // Count distinct funded cards, not funding rows: one card can have multiple
    // funding records (for example, when more than one wallet contributes).
    // Include the signed-in player even if they have no leaderboard prize entry.
    const userIds = [...new Set([...leaderboard.standings.map((entry) => entry.userId), player.id])];
    const fundedCards = userIds.length
      ? await prisma.cardFunding.findMany({
          where: {
            createdAt: { gte: leaderboard.periodStart, lte: now },
            card: { userId: { in: userIds } },
          },
          distinct: ["cardId"],
          select: {
            cardId: true,
            card: { select: { userId: true } },
          },
        })
      : [];

    const cardsPurchasedByUser = new Map<string, number>();
    for (const funding of fundedCards) {
      const userId = funding.card.userId;
      cardsPurchasedByUser.set(userId, (cardsPurchasedByUser.get(userId) ?? 0) + 1);
    }

    const [rewardConfigs, playerReward] = await Promise.all([
      prisma.leaderboardRewardConfig.findMany({
        where: { periodType: period, isActive: true },
        orderBy: { rank: "asc" },
        select: { rank: true, rewardAmount: true },
      }),
      prisma.leaderboardRewardPayout.findUnique({
        where: {
          userId_periodType_periodStart: {
            userId: player.id,
            periodType: period,
            periodStart: leaderboard.periodStart,
          },
        },
        select: { rank: true, rewardAmount: true, status: true, paidAt: true },
      }),
    ]);

    const rewardForRank = (rank: number | null) =>
      rank === null ? null : rewardConfigs.find((reward) => reward.rank === rank)?.rewardAmount.toFixed(2) ?? null;

    const standings = leaderboard.standings.map((entry) => ({
      rank: entry.rank,
      userId: entry.userId,
      username: entry.username,
      firstName: entry.firstName,
      lastName: entry.lastName,
      totalPrizeAmount: serializeDecimal(entry.totalPrizeAmount),
      winningCardCount: entry.winningCardCount,
      cardsPurchased: cardsPurchasedByUser.get(entry.userId) ?? 0,
      isCurrentPlayer: entry.userId === player.id,
      configuredReward: rewardForRank(entry.rank),
    }));

    return NextResponse.json({
      period,
      periodStart: leaderboard.periodStart.toISOString(),
      totalPlayers: allEntries.length,
      standings,
      currentPlayer: {
        rank: playerEntry ? playerRank : null,
        totalPrizeAmount: playerEntry ? serializeDecimal(playerEntry.totalPrizeAmount) : "0.00",
        winningCardCount: playerEntry?.winningCardCount ?? 0,
        cardsPurchased: cardsPurchasedByUser.get(player.id) ?? 0,
        configuredReward: rewardForRank(playerEntry ? playerRank : null),
        rewardPayout: playerReward ? {
          rank: playerReward.rank,
          amount: playerReward.rewardAmount.toFixed(2),
          status: playerReward.status,
          paidAt: playerReward.paidAt?.toISOString() ?? null,
        } : null,
      },
      rewardConfiguration: rewardConfigs.map((reward) => ({
        rank: reward.rank,
        amount: reward.rewardAmount.toFixed(2),
      })),
      serverTime: now.toISOString(),
    });
  } catch (error) {
    console.error("Player rankings API error:", error);
    return NextResponse.json({ error: "Unable to load rankings right now." }, { status: 500 });
  }
}
