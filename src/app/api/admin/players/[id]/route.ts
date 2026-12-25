
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/admin";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  _request: Request,
  { params }: RouteContext,
) {
  const auth = await requireAdmin();

  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await params;

  if (!id) {
    return NextResponse.json(
      { error: "Player ID is required." },
      { status: 400 },
    );
  }

  try {
    const player = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        telegramUsername: true,
        preferredLanguage: true,
        theme: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        wallets: {
          select: {
            id: true,
            type: true,
            currency: true,
            balance: true,
            reservedAmount: true,
            status: true,
          },
          orderBy: { type: "asc" },
        },
        _count: {
          select: {
            cards: true,
            deposits: true,
            withdrawals: true,
            referrals: true,
            promoRedemptions: true,
          },
        },
      },
    });

    if (!player) {
      return NextResponse.json(
        { error: "Player not found." },
        { status: 404 },
      );
    }

    
return NextResponse.json({
  player: {
    ...player,
    wallets: player.wallets.map((wallet) => ({
      ...wallet,
      balance: wallet.balance.toString(),
      reservedAmount: wallet.reservedAmount.toString(),
    })),
  },
  permissions: {
    canChangeStatus:
      auth.admin.role === "OWNER" ||
      auth.admin.role === "SUPPORT_AGENT",
  },
});

  } catch (error) {
    console.error("Admin player details error:", error);

    return NextResponse.json(
      { error: "Unable to load player details." },
      { status: 500 },
    );
  }
}
