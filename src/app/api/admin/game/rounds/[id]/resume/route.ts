
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { controlRound } from "@/lib/game/round-control-service";
import { publishRoundEvent } from "@/lib/game/game-events";

type Context = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Context) {
  const auth = await requireAdmin(["OWNER", "GAME_MANAGER"]);
  if (!auth.ok) return auth.response;

  const { id } = await params;

  try {
    const result = await controlRound(id, "RESUME");

    if (!result.ok) {
      return NextResponse.json(
        { error: result.reason === "NOT_FOUND" ? "Round not found." : "Round cannot be resumed from its current status." },
        { status: result.reason === "NOT_FOUND" ? 404 : 409 },
      );
    }

    void publishRoundEvent(
      "ROUND_RESUMED",
      id,
      result.round.roundNumber,
      {
        status: result.round.status,
        salesClosesAt: result.round.salesClosesAt,
      },
    ).catch((error) => console.error("Realtime publish failed:", error));

    return NextResponse.json({
      success: true,
      round: {
        id: result.round.id,
        roundNumber: result.round.roundNumber.toString(),
        status: result.round.status,
        salesClosesAt: result.round.salesClosesAt,
      },
    });
  } catch (error) {
    console.error("Resume round failed:", error);
    return NextResponse.json({ error: "Unable to resume the round." }, { status: 500 });
  }
}
