
import { NextRequest, NextResponse } from "next/server";

import { getCurrentPlayer } from "@/lib/auth/sessions";
import { getPlayerPrizes } from "@/lib/game/player-prize-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const player = await getCurrentPlayer();

    if (!player) {
      return NextResponse.json(
        { error: "Player authentication required." },
        { status: 401 },
      );
    }

    const searchParams = request.nextUrl.searchParams;
    const page = Number(searchParams.get("page") ?? "1");
    const limit = Number(searchParams.get("limit") ?? "10");

    if (
      !Number.isInteger(page) ||
      !Number.isInteger(limit) ||
      page < 1 ||
      limit < 1
    ) {
      return NextResponse.json(
        { error: "Invalid pagination parameters." },
        { status: 400 },
      );
    }

    const data = await getPlayerPrizes(player.id, page, limit);

    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
      },
    });
  } catch (error) {
    console.error("Player prizes API error:", error);

    return NextResponse.json(
      { error: "Unable to load prize information." },
      { status: 500 },
    );
  }
}
