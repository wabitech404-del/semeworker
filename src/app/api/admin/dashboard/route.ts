
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth/sessions";
export const dynamic = "force-dynamic";

const ADDIS_TIME_ZONE = "Africa/Addis_Ababa";
const DAY_MS = 24 * 60 * 60 * 1000;

function getAddisDayStart(date: Date): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: ADDIS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);

  // Addis Ababa is UTC+3.
  return new Date(Date.UTC(year, month - 1, day) - 3 * 60 * 60 * 1000);
}

function decimalToNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  return Number(String(value));
}
//return Number(value.toString());


export async function GET() {
  try {
    const admin = await getCurrentAdmin();

    if (!admin) {
      return NextResponse.json(
        { error: "Unauthorized." },
        { status: 401 },
      );
    }

    const canViewFinance =
      admin.role === "OWNER" || admin.role === "FINANCE_ADMIN";

    const now = new Date();
    const todayStart = getAddisDayStart(now);
    const chartStart = new Date(todayStart.getTime() - 6 * DAY_MS);
    const tomorrowStart = new Date(todayStart.getTime() + DAY_MS);
    const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const [
      totalPlayers,
      activePlayers,
      restrictedPlayers,
      suspendedPlayers,
      pendingDeposits,
      pendingWithdrawals,
      activeRound,
      recentActivity,
      failedLogins,
      criticalActivity,
      walletTotals,
      approvedDepositsToday,
      paidWithdrawalsToday,
      prizesPaidToday,
      chartRows,
    ] = await Promise.all([
      prisma.user.count(),

      prisma.user.count({
        where: { status: "ACTIVE" },
      }),

      prisma.user.count({
        where: { status: "RESTRICTED" },
      }),

      prisma.user.count({
        where: { status: "SUSPENDED" },
      }),

      prisma.deposit.aggregate({
        where: { status: "PENDING" },
        _count: { _all: true },
        _sum: { amount: true },
      }),

      prisma.withdrawal.aggregate({
        where: {
          status: { in: ["PENDING", "PROCESSING"] },
        },
        _count: { _all: true },
        _sum: { amount: true },
      }),

      prisma.gameRound.findFirst({
        where: {
          status: {
            in: ["SALES_OPEN", "DRAWING", "PAUSED", "SETTLING"],
          },
        },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          roundNumber: true,
          status: true,
          salesOpensAt: true,
          salesClosesAt: true,
          drawStartedAt: true,
          lastConfirmedDraw: true,
          config: {
            select: {
              cardPrice: true,
            },
          },
          _count: {
            select: {
              cards: true,
              draws: true,
            },
          },
        },
      }),

      prisma.auditLog.findMany({
        take: 8,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          action: true,
          entityType: true,
          entityId: true,
          severity: true,
          createdAt: true,
          admin: {
            select: { email: true },
          },
        },
      }),

      prisma.adminLoginAttempt.count({
        where: {
          succeeded: false,
          createdAt: { gte: last24Hours },
        },
      }),

      prisma.auditLog.count({
        where: {
          severity: "CRITICAL",
          createdAt: { gte: last24Hours },
        },
      }),

      canViewFinance
        ? prisma.wallet.groupBy({
            by: ["type"],
            where: { status: "ACTIVE" },
            _sum: {
              balance: true,
              reservedAmount: true,
            },
          })
        : Promise.resolve([]),

      canViewFinance
        ? prisma.deposit.aggregate({
            where: {
              status: "APPROVED",
              reviewedAt: {
                gte: todayStart,
                lt: tomorrowStart,
              },
            },
            _sum: { amount: true },
            _count: { _all: true },
          })
        : Promise.resolve(null),

      canViewFinance
        ? prisma.withdrawal.aggregate({
            where: {
              status: "PAID",
              completedAt: {
                gte: todayStart,
                lt: tomorrowStart,
              },
            },
            _sum: { amount: true },
            _count: { _all: true },
          })
        : Promise.resolve(null),

      canViewFinance
        ? prisma.prizeResult.aggregate({
            where: {
              paidAt: {
                gte: todayStart,
                lt: tomorrowStart,
              },
            },
            _sum: { prizeAmount: true },
            _count: { _all: true },
          })
        : Promise.resolve(null),

      prisma.$queryRaw<
        Array<{
          day: Date;
          cards: unknown;
          deposits: unknown;
          withdrawals: unknown;
          prizes: unknown;
        }>
      >`
        SELECT
          days.day AS day,

          COALESCE((
            SELECT SUM(b.purchase_price)
            FROM bingo_cards b
            WHERE b.purchased_at >= days.day
              AND b.purchased_at < days.day + INTERVAL '1 day'
          ), 0) AS cards,

          COALESCE((
            SELECT SUM(d.amount)
            FROM deposits d
            WHERE d.status = 'APPROVED'
              AND d.reviewed_at >= days.day
              AND d.reviewed_at < days.day + INTERVAL '1 day'
          ), 0) AS deposits,

          COALESCE((
            SELECT SUM(w.amount)
            FROM withdrawals w
            WHERE w.status = 'PAID'
              AND w.completed_at >= days.day
              AND w.completed_at < days.day + INTERVAL '1 day'
          ), 0) AS withdrawals,

          COALESCE((
            SELECT SUM(p.prize_amount)
            FROM prize_results p
            WHERE p.paid_at >= days.day
              AND p.paid_at < days.day + INTERVAL '1 day'
          ), 0) AS prizes

        FROM generate_series(
          ${chartStart}::timestamptz,
          ${todayStart}::timestamptz,
          INTERVAL '1 day'
        ) AS days(day)

        ORDER BY days.day ASC
      `,
    ]);

    const wallets = {
      PLAY: { balance: 0, reserved: 0 },
      MAIN: { balance: 0, reserved: 0 },
    };

    for (const wallet of walletTotals) {
      wallets[wallet.type] = {
        balance: decimalToNumber(wallet._sum.balance),
        reserved: decimalToNumber(wallet._sum.reservedAmount),
      };
    }

    const chart = chartRows.map((row) => ({
      date: row.day.toISOString(),
      cardSales: decimalToNumber(row.cards),
      deposits: canViewFinance ? decimalToNumber(row.deposits) : null,
      withdrawals: canViewFinance
        ? decimalToNumber(row.withdrawals)
        : null,
      prizes: canViewFinance ? decimalToNumber(row.prizes) : null,
    }));

    return NextResponse.json(
      {
        generatedAt: now.toISOString(),

        permissions: {
          canViewFinance,
        },

        players: {
          total: totalPlayers,
          active: activePlayers,
          restricted: restrictedPlayers,
          suspended: suspendedPlayers,
        },

        payments: {
          pendingDeposits: pendingDeposits._count._all,
          pendingDepositAmount: canViewFinance
            ? decimalToNumber(pendingDeposits._sum.amount)
            : null,

          pendingWithdrawals: pendingWithdrawals._count._all,
          pendingWithdrawalAmount: canViewFinance
            ? decimalToNumber(pendingWithdrawals._sum.amount)
            : null,
        },

        round: activeRound
          ? {
              id: activeRound.id,
              number: activeRound.roundNumber.toString(),
              status: activeRound.status,
              salesOpensAt: activeRound.salesOpensAt,
              salesClosesAt: activeRound.salesClosesAt,
              drawStartedAt: activeRound.drawStartedAt,
              confirmedDraws: activeRound.lastConfirmedDraw,
              cardCount: activeRound._count.cards,
              drawRecordCount: activeRound._count.draws,
              cardPrice: activeRound.config.cardPrice.toString(),
            }
          : null,

        finance: canViewFinance
          ? {
              wallets,
              approvedDepositsToday: {
                amount: decimalToNumber(
                  approvedDepositsToday?._sum.amount,
                ),
                count: approvedDepositsToday?._count._all ?? 0,
              },
              paidWithdrawalsToday: {
                amount: decimalToNumber(
                  paidWithdrawalsToday?._sum.amount,
                ),
                count: paidWithdrawalsToday?._count._all ?? 0,
              },
              prizesPaidToday: {
                amount: decimalToNumber(prizesPaidToday?._sum.prizeAmount),
                count: prizesPaidToday?._count._all ?? 0,
              },
            }
          : null,

        security: {
          failedLoginsLast24Hours: failedLogins,
          criticalEventsLast24Hours: criticalActivity,
        },

        recentActivity: recentActivity.map((item) => ({
          id: item.id,
          action: item.action,
          entityType: item.entityType,
          entityId: item.entityId,
          severity: item.severity,
          createdAt: item.createdAt,
          adminEmail: item.admin?.email ?? "System",
        })),

        chart,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      },
    );
  } catch (error) {
    console.error("[ADMIN_DASHBOARD_GET]", error);

    return NextResponse.json(
      { error: "Unable to load dashboard statistics." },
      { status: 500 },
    );
  }
}
