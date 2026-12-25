
import { NextRequest, NextResponse } from "next/server";
import { UserStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/admin";

const PAGE_SIZE_DEFAULT = 20;
const PAGE_SIZE_MAX = 50;

export async function GET(request: NextRequest) {
  const auth = await requireAdmin();

  if (!auth.ok) {
    return auth.response;
  }

  const { searchParams } = new URL(request.url);

  const search = (searchParams.get("search") ?? "").trim();
  const statusParam = searchParams.get("status") ?? "ALL";

  const pageValue = Number(searchParams.get("page") ?? "1");
  const limitValue = Number(
    searchParams.get("limit") ?? String(PAGE_SIZE_DEFAULT),
  );

  const page =
    Number.isFinite(pageValue) && pageValue > 0
      ? Math.floor(pageValue)
      : 1;

  const limit =
    Number.isFinite(limitValue) && limitValue > 0
      ? Math.min(Math.floor(limitValue), PAGE_SIZE_MAX)
      : PAGE_SIZE_DEFAULT;

  const validStatuses = Object.values(UserStatus);
  const status =
    validStatuses.includes(statusParam as UserStatus)
      ? (statusParam as UserStatus)
      : null;

  const where = {
    ...(status ? { status } : {}),
    ...(search
      ? {
          OR: [
            {
              firstName: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
            {
              lastName: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
            {
              telegramUsername: {
                contains: search.replace(/^@/, ""),
                mode: "insensitive" as const,
              },
            },
            {
              telegramUserId: {
                contains: search,
              },
            },
          ],
        }
      : {}),
  };

  try {
    const [total, players] = await prisma.$transaction([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          telegramUsername: true,
          preferredLanguage: true,
          status: true,
          createdAt: true,
          wallets: {
            select: {
              type: true,
              balance: true,
              reservedAmount: true,
              status: true,
            },
          },
          _count: {
            select: {
              cards: true,
              deposits: true,
              withdrawals: true,
            },
          },
        },
      }),
    ]);

    return NextResponse.json({
      players: players.map((player) => ({
        id: player.id,
        firstName: player.firstName,
        lastName: player.lastName,
        telegramUsername: player.telegramUsername,
        preferredLanguage: player.preferredLanguage,
        status: player.status,
        createdAt: player.createdAt,
        wallets: player.wallets.map((wallet) => ({
          type: wallet.type,
          balance: wallet.balance.toString(),
          reservedAmount: wallet.reservedAmount.toString(),
          status: wallet.status,
        })),
        counts: player._count,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Admin player directory error:", error);

    return NextResponse.json(
      { error: "Unable to load players." },
      { status: 500 },
    );
  }
}
