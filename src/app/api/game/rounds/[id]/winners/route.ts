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
    const results = await prisma.prizeResult.findMany({
      where: { roundId: id },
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
    });

    return NextResponse.json({
      success: true,
      winners: results.map((w) => {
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
      }),
    });
  } catch (error) {
    console.error("GET round winners failed:", error);
    return NextResponse.json(
      { error: "Unable to load winners." },
      { status: 500 },
    );
  }
}