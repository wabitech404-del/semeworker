
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_RANGE_DAYS = 366;

function parseDate(value: string | null): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return date;
}

function addDays(date: Date, days: number) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function formatAmount(value: { toFixed: (digits: number) => string } | null) {
  return value ? value.toFixed(2) : "0.00";
}


function groupCounts<T extends { _count: { _all: number } }>(
  rows: T[],
  key: keyof T,
) {
  return Object.fromEntries(
    rows.map((row) => [String(row[key]), row._count._all]),
  );
}


export async function GET(request: NextRequest) {
  const auth = await requireAdmin(["OWNER"]);

  if (!auth.ok) return auth.response;

  try {
    const params = request.nextUrl.searchParams;
    const today = new Date();
    const defaultTo = new Date(
      Date.UTC(
        today.getUTCFullYear(),
        today.getUTCMonth(),
        today.getUTCDate(),
      ),
    );
    const defaultFrom = addDays(defaultTo, -29);

    const fromValue = params.get("from");
    const toValue = params.get("to");

    const from = fromValue ? parseDate(fromValue) : defaultFrom;
    const toDate = toValue ? parseDate(toValue) : defaultTo;

    if (!from) {
      return NextResponse.json(
        { error: "Invalid start date. Use YYYY-MM-DD." },
        { status: 400 },
      );
    }

    if (!toDate) {
      return NextResponse.json(
        { error: "Invalid end date. Use YYYY-MM-DD." },
        { status: 400 },
      );
    }

    if (from > toDate) {
      return NextResponse.json(
        { error: "Start date must not be after end date." },
        { status: 400 },
      );
    }

    const rangeDays =
      Math.floor((toDate.getTime() - from.getTime()) / 86_400_000) + 1;

    if (rangeDays > MAX_RANGE_DAYS) {
      return NextResponse.json(
        { error: `Date range cannot exceed ${MAX_RANGE_DAYS} days.` },
        { status: 400 },
      );
    }

    // Exclusive upper bound includes the complete selected end date.
    const toExclusive = addDays(toDate, 1);

    const dateFilter = {
      gte: from,
      lt: toExclusive,
    };

    const [
      approvedDeposits,
      paidWithdrawals,
      cardSales,
      cardsSold,
      prizePayouts,
      referralRewards,
      promoRewards,
      leaderboardRewards,
      depositStatuses,
      withdrawalStatuses,
      registrations,
      playerStatuses,
      roundStatuses,
      roundCount,
      drawCount,
      carryForwardStatuses,
      carryForwardTotals,
      referralStatuses,
      referralCount,
      promoStatuses,
      promoCount,
    ] = await Promise.all([
      prisma.deposit.aggregate({
        where: {
          status: "APPROVED",
          financialOperationId: { not: null },
          reviewedAt: dateFilter,
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),

      prisma.withdrawal.aggregate({
        where: {
          status: "PAID",
          financialOperationId: { not: null },
          completedAt: dateFilter,
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),

      prisma.cardFunding.aggregate({
        where: {
          createdAt: dateFilter,
          operationId: { not: null },
        },
        _sum: { amount: true },
      }),

      prisma.bingoCard.count({
        where: { purchasedAt: dateFilter },
      }),

      prisma.prizeResult.aggregate({
        where: {
          createdAt: dateFilter,
          financialOperationId: { not: null },
        },
        _sum: { prizeAmount: true },
        _count: { _all: true },
      }),

      prisma.referralReward.aggregate({
        where: {
          createdAt: dateFilter,
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),

      prisma.promoRedemption.aggregate({
        where: {
          redeemedAt: dateFilter,
          status: "REWARDED",
          operationId: { not: null },
        },
        _sum: { rewardAmount: true },
        _count: { _all: true },
      }),

      prisma.leaderboardRewardPayout.aggregate({
        where: {
          paidAt: dateFilter,
          status: "PAID",
          financialOperationId: { not: null },
        },
        _sum: { rewardAmount: true },
        _count: { _all: true },
      }),

      prisma.deposit.groupBy({
        by: ["status"],
        where: { submittedAt: dateFilter },
        _count: { _all: true },
      }),

      prisma.withdrawal.groupBy({
        by: ["status"],
        where: { requestedAt: dateFilter },
        _count: { _all: true },
      }),

      prisma.user.count({
        where: { createdAt: dateFilter },
      }),

      prisma.user.groupBy({
        by: ["status"],
        where: { createdAt: dateFilter },
        _count: { _all: true },
      }),

      prisma.gameRound.groupBy({
        by: ["status"],
        where: { createdAt: dateFilter },
        _count: { _all: true },
      }),

      prisma.gameRound.count({
        where: { createdAt: dateFilter },
      }),

      prisma.drawnNumber.count({
        where: {
          drawnAt: dateFilter,
          status: "CONFIRMED",
        },
      }),

      prisma.carryForward.groupBy({
        by: ["status"],
        where: { createdAt: dateFilter },
        _count: { _all: true },
      }),

      prisma.carryForward.groupBy({
        by: ["status"],
        where: { createdAt: dateFilter },
        _sum: { amount: true },
      }),

      prisma.referral.groupBy({
        by: ["status"],
        where: { createdAt: dateFilter },
        _count: { _all: true },
      }),

      prisma.referral.count({
        where: { createdAt: dateFilter },
      }),

      prisma.promoRedemption.groupBy({
        by: ["status"],
        where: { redeemedAt: dateFilter },
        _count: { _all: true },
      }),

      prisma.promoRedemption.count({
        where: { redeemedAt: dateFilter },
      }),
    ]);

    const carryForwardAmounts = Object.fromEntries(
      carryForwardTotals.map((item) => [
        item.status,
        formatAmount(item._sum.amount),
      ]),
    );

    return NextResponse.json(
      {
        range: {
          from: from.toISOString().slice(0, 10),
          to: toDate.toISOString().slice(0, 10),
          days: rangeDays,
        },

        finance: {
          approvedDeposits: {
            amount: formatAmount(approvedDeposits._sum.amount),
            count: approvedDeposits._count._all,
          },
          paidWithdrawals: {
            amount: formatAmount(paidWithdrawals._sum.amount),
            count: paidWithdrawals._count._all,
          },
          cardSales: {
            amount: formatAmount(cardSales._sum.amount),
            cardsSold,
          },
          prizePayouts: {
            amount: formatAmount(prizePayouts._sum.prizeAmount),
            count: prizePayouts._count._all,
          },
          referralRewards: {
            amount: formatAmount(referralRewards._sum.amount),
            count: referralRewards._count._all,
          },
          promoRewards: {
            amount: formatAmount(promoRewards._sum.rewardAmount),
            count: promoRewards._count._all,
          },
          leaderboardRewards: {
            amount: formatAmount(leaderboardRewards._sum.rewardAmount),
            count: leaderboardRewards._count._all,
          },
        },

        players: {
          registrations,
          byStatus: groupCounts(playerStatuses, "status"),
        },

        deposits: {
          byStatus: groupCounts(depositStatuses, "status"),
        },

        withdrawals: {
          byStatus: groupCounts(withdrawalStatuses, "status"),
        },

        game: {
          rounds: roundCount,
          roundsByStatus: groupCounts(roundStatuses, "status"),
          confirmedDraws: drawCount,
          cardsSold,
        },

        prizes: {
          totalAmount: formatAmount(prizePayouts._sum.prizeAmount),
          totalResults: prizePayouts._count._all,
        },

        carryForwards: {
          byStatus: groupCounts(carryForwardStatuses, "status"),
          amountsByStatus: carryForwardAmounts,
        },

        referrals: {
          total: referralCount,
          byStatus: groupCounts(referralStatuses, "status"),
        },

        promotions: {
          totalRedemptions: promoCount,
          byStatus: groupCounts(promoStatuses, "status"),
          rewardedAmount: formatAmount(promoRewards._sum.rewardAmount),
        },
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    console.error("Admin reports query failed:", error);

    return NextResponse.json(
      { error: "Unable to load reports." },
      { status: 500 },
    );
  }
}
