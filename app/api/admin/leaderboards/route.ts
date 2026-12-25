import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/admin";
import {
  calculateLeaderboard,
  getLeaderboard,
  getLeaderboardPeriodStart,
  type LeaderboardPeriod,
} from "@/lib/game/leaderboard-service";
import { processLeaderboardRewardPayouts } from "@/lib/game/leaderboard-reward-service";

const VALID_PERIODS: LeaderboardPeriod[] = [
  "TODAY",
  "WEEK",
  "MONTH",
  "ALL_TIME",
];

function parsePeriod(value: string | null): LeaderboardPeriod | null {
  if (!value) return "TODAY";

  return VALID_PERIODS.includes(value as LeaderboardPeriod)
    ? (value as LeaderboardPeriod)
    : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function parseRewardRows(value: unknown) {
  if (!Array.isArray(value)) {
    throw new Error("Rewards must be an array.");
  }

  const rows = value.map((item) => {
    if (!isRecord(item)) {
      throw new Error("Invalid reward configuration.");
    }

    const rank = Number(item.rank);
    const amountText = String(item.rewardAmount ?? "");
    const isActive = item.isActive;

    if (!Number.isInteger(rank) || rank < 1 || rank > 100) {
      throw new Error("Reward rank must be between 1 and 100.");
    }

    if (!/^\d{1,12}(\.\d{1,2})?$/.test(amountText)) {
      throw new Error(
        `Invalid reward amount for rank ${rank}. Use up to two decimal places.`,
      );
    }

    const rewardAmount = new Prisma.Decimal(amountText);

    if (!rewardAmount.isFinite() || rewardAmount.lte(0)) {
      throw new Error("Reward amounts must be greater than zero.");
    }

    if (typeof isActive !== "boolean") {
      throw new Error(`Invalid active setting for rank ${rank}.`);
    }

    return {
      rank,
      rewardAmount,
      isActive,
    };
  });

  const ranks = rows.map((row) => row.rank);

  if (new Set(ranks).size !== ranks.length) {
    throw new Error("Each reward rank can only appear once.");
  }

  return rows;
}

export async function GET(request: NextRequest) {
  const auth = await requireAdmin([
    "OWNER",
    "GAME_MANAGER",
    "FINANCE_ADMIN",
  ]);

  if (!auth.ok) return auth.response;

  const period = parsePeriod(
    request.nextUrl.searchParams.get("period"),
  );

  if (!period) {
    return NextResponse.json(
      { error: "Invalid leaderboard period." },
      { status: 400 },
    );
  }

  try {
    await calculateLeaderboard({ period });

    const periodStart = getLeaderboardPeriodStart(period);

    const [leaderboard, rewardConfigs, payouts] = await Promise.all([
      getLeaderboard({
        period,
        limit: 200,
      }),
      prisma.leaderboardRewardConfig.findMany({
        where: { periodType: period },
        orderBy: { rank: "asc" },
      }),
      prisma.leaderboardRewardPayout.findMany({
        where: {
          periodType: period,
          periodStart,
        },
        include: {
          user: {
            select: {
              id: true,
              telegramUsername: true,
              firstName: true,
              lastName: true,
            },
          },
        },
        orderBy: [
          { rank: "asc" },
          { createdAt: "desc" },
        ],
      }),
    ]);

    return NextResponse.json({
      period,
      periodStart: periodStart.toISOString(),
      standings: leaderboard.standings.map((entry) => ({
        ...entry,
        totalPrizeAmount: entry.totalPrizeAmount.toString(),
      })),
      totalPlayers: leaderboard.totalPlayers,
      rewardConfigs: rewardConfigs.map((config) => ({
        id: config.id,
        rank: config.rank,
        rewardAmount: config.rewardAmount.toString(),
        isActive: config.isActive,
      })),
      payouts: payouts.map((payout) => ({
        id: payout.id,
        userId: payout.userId,
        username: payout.user.telegramUsername,
        firstName: payout.user.firstName,
        lastName: payout.user.lastName,
        rank: payout.rank,
        rewardAmount: payout.rewardAmount.toString(),
        status: payout.status,
        paidAt: payout.paidAt?.toISOString() ?? null,
        failureReason: payout.failureReason,
      })),
      permissions: {
        canConfigure: auth.admin.role === "OWNER",
        canProcess:
          auth.admin.role === "OWNER" ||
          auth.admin.role === "FINANCE_ADMIN",
      },
      serverTime: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Admin leaderboard GET failed:", error);

    return NextResponse.json(
      { error: "Unable to load leaderboard information." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin(["OWNER"]);

  if (!auth.ok) return auth.response;

  try {
    const body: unknown = await request.json();

    if (!isRecord(body)) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 },
      );
    }

    const period = parsePeriod(
      typeof body.period === "string" ? body.period : null,
    );

    if (!period) {
      return NextResponse.json(
        { error: "Invalid leaderboard period." },
        { status: 400 },
      );
    }

    const rows = parseRewardRows(body.rewards);

    await prisma.$transaction(
      async (tx) => {
        for (const row of rows) {
          await tx.leaderboardRewardConfig.upsert({
            where: {
              periodType_rank: {
                periodType: period,
                rank: row.rank,
              },
            },
            create: {
              periodType: period,
              rank: row.rank,
              rewardAmount: row.rewardAmount,
              isActive: row.isActive,
              updatedByAdminId: auth.admin.id,
            },
            update: {
              rewardAmount: row.rewardAmount,
              isActive: row.isActive,
              updatedByAdminId: auth.admin.id,
            },
          });
        }

        const submittedRanks = rows.map((row) => row.rank);

        await tx.leaderboardRewardConfig.updateMany({
          where: {
            periodType: period,
            ...(submittedRanks.length
              ? { rank: { notIn: submittedRanks } }
              : {}),
          },
          data: {
            isActive: false,
            updatedByAdminId: auth.admin.id,
          },
        });

        await tx.auditLog.create({
          data: {
            adminId: auth.admin.id,
            action: "LEADERBOARD_REWARD_CONFIG_UPDATED",
            entityType: "LEADERBOARD_REWARD_CONFIG",
            entityId: period,
            details: {
              period,
              rewards: rows.map((row) => ({
                rank: row.rank,
                rewardAmount: row.rewardAmount.toString(),
                isActive: row.isActive,
              })),
            },
          },
        });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 5000,
        timeout: 20000,
      },
    );

    return NextResponse.json({
      success: true,
      message: "Leaderboard rewards saved.",
    });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 },
      );
    }

    console.error("Admin leaderboard PATCH failed:", error);

    return NextResponse.json(
      { error: "Unable to save leaderboard rewards." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin([
    "OWNER",
    "FINANCE_ADMIN",
  ]);

  if (!auth.ok) return auth.response;

  try {
    const body: unknown = await request.json();

    if (!isRecord(body)) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 },
      );
    }

    const period = parsePeriod(
      typeof body.period === "string" ? body.period : null,
    );

    if (!period) {
      return NextResponse.json(
        { error: "Invalid leaderboard period." },
        { status: 400 },
      );
    }

    const result = await processLeaderboardRewardPayouts({
      period,
      adminId: auth.admin.id,
    });

    return NextResponse.json({
      success: true,
      message: "Leaderboard payout processing completed.",
      result: {
        ...result,
        periodStart: result.periodStart.toISOString(),
        periodEnd: result.periodEnd.toISOString(),
      },
    });
  } catch (error) {
    console.error("Admin leaderboard POST failed:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to process leaderboard rewards.",
      },
      { status: 500 },
    );
  }
}