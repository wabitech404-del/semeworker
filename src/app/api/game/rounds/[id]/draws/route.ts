
import { NextResponse } from "next/server";
import { DrawStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(
  _request: Request,
  context: RouteContext,
) {
  const { id } = await context.params;

  const round = await prisma.gameRound.findUnique({
    where: { id },
    select: {
      id: true,
      roundNumber: true,
      status: true,
      lastConfirmedDraw: true,
      integrityHash: true,
      draws: {
        where: { status: DrawStatus.CONFIRMED },
        orderBy: { sequence: "asc" },
        select: {
          sequence: true,
          number: true,
          letter: true,
          drawnAt: true,
        },
      },
    },
  });

  if (!round) {
    return NextResponse.json(
      { error: "Round not found." },
      { status: 404 },
    );
  }

  return NextResponse.json({
    round: {
      ...round,
      roundNumber: round.roundNumber.toString(),
    },
  });
}
