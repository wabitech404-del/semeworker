import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentPlayer } from "@/lib/auth/sessions";

export const runtime = "nodejs";

function normalizeOptionalText(
  value: unknown,
  maxLength: number,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") return undefined;

  const normalized = value.trim();

  if (normalized.length > maxLength) return undefined;

  return normalized || null;
}

export async function GET() {
  try {
    const player = await getCurrentPlayer();

    if (!player) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: player.id },
      select: {
        id: true,
        telegramUserId: true,
        telegramUsername: true,
        firstName: true,
        lastName: true,
        phoneNumber: true,
        preferredLanguage: true,
        theme: true,
        status: true,
        createdAt: true,
        wallets: {
          select: {
            type: true,
            currency: true,
            balance: true,
            reservedAmount: true,
            status: true,
          },
        },
        _count: {
          select: {
            cards: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: "Player account not found." },
        { status: 404 },
      );
    }

    const [prizeSummary, winningCards] = await Promise.all([
      prisma.prizeResult.aggregate({
        where: {
          card: { userId: player.id },
          paidAt: { not: null },
        },
        _sum: { prizeAmount: true },
      }),
      prisma.prizeResult.findMany({
        where: {
          card: { userId: player.id },
          paidAt: { not: null },
        },
        select: { cardId: true },
        distinct: ["cardId"],
      }),
    ]);

    return NextResponse.json({
      profile: {
        ...user,
        wallets: user.wallets.map((wallet) => ({
          ...wallet,
          balance: wallet.balance.toString(),
          reservedAmount: wallet.reservedAmount.toString(),
        })),
      },
      statistics: {
        cardsPurchased: user._count.cards,
        winningCards: winningCards.length,
        totalPrizesWon: (prizeSummary._sum.prizeAmount ?? 0).toString(),
      },
    });
  } catch (error) {
    console.error("Player profile GET error:", error);

    return NextResponse.json(
      { error: "Unable to load your profile." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const player = await getCurrentPlayer();

    if (!player) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    const body: unknown = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 },
      );
    }

    const data = body as Record<string, unknown>;

    const firstName = normalizeOptionalText(data.firstName, 100);
    const lastName = normalizeOptionalText(data.lastName, 100);
    const phoneNumber = normalizeOptionalText(data.phoneNumber, 30);

    if (
      (data.firstName !== undefined && firstName === undefined) ||
      (data.lastName !== undefined && lastName === undefined) ||
      (data.phoneNumber !== undefined && phoneNumber === undefined)
    ) {
      return NextResponse.json(
        { error: "One or more profile fields are invalid." },
        { status: 400 },
      );
    }

    if (
      data.preferredLanguage !== undefined &&
      data.preferredLanguage !== "en" &&
      data.preferredLanguage !== "am"
    ) {
      return NextResponse.json(
        { error: "Choose a supported language." },
        { status: 400 },
      );
    }

    const updateData: {
      firstName?: string | null;
      lastName?: string | null;
      phoneNumber?: string | null;
      preferredLanguage?: string;
    } = {};

    if (data.firstName !== undefined) updateData.firstName = firstName;
    if (data.lastName !== undefined) updateData.lastName = lastName;
    if (data.phoneNumber !== undefined) updateData.phoneNumber = phoneNumber;

    if (data.preferredLanguage !== undefined) {
      updateData.preferredLanguage = data.preferredLanguage;
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { error: "No valid profile changes were provided." },
        { status: 400 },
      );
    }

    const updated = await prisma.user.update({
      where: { id: player.id },
      data: updateData,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phoneNumber: true,
        preferredLanguage: true,
        telegramUsername: true,
      },
    });

    return NextResponse.json({
      message: "Profile updated successfully.",
      profile: updated,
    });
  } catch (error) {
    console.error("Player profile PATCH error:", error);

    return NextResponse.json(
      { error: "Unable to update your profile." },
      { status: 500 },
    );
  }
}