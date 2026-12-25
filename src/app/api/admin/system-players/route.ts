import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(["OWNER"]);
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
  const pageSize = Math.min(200, Math.max(1, Number(url.searchParams.get("pageSize") ?? "50")));
  const search = (url.searchParams.get("search") ?? "").trim();

  const where = {
    isSystemPlayer: true,
    ...(search
      ? {
          OR: [
            { firstName: { contains: search, mode: "insensitive" as const } },
            { lastName: { contains: search, mode: "insensitive" as const } },
            { phoneNumber: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phoneNumber: true,
        preferredLanguage: true,
        status: true,
        createdAt: true,
        _count: {
          select: {
            cards: true,
          },
        },
      },
    }),
    prisma.user.count({ where }),
  ]);

  // Aggregate prize wins per bot for display
  const userIds = users.map((u) => u.id);
  const prizeAgg = userIds.length
    ? await prisma.prizeResult.groupBy({
        by: ["cardId"],
        where: { card: { userId: { in: userIds } } },
        _sum: { prizeAmount: true },
      })
    : [];

  return NextResponse.json({
    page,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
    players: users.map((u) => ({
      id: u.id,
      firstName: u.firstName,
      lastName: u.lastName,
      phoneNumber: u.phoneNumber,
      preferredLanguage: u.preferredLanguage,
      status: u.status,
      createdAt: u.createdAt,
      totalCardsPurchased: u._count.cards,
    })),
  });
}