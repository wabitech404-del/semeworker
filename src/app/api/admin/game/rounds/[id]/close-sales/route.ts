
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
    const result = await controlRound(id, "CLOSE_SALES");

    if (!result.ok) {
      return NextResponse.json(
        { error: result.reason === "NOT_FOUND" ? "Round not found." : "Round cannot close sales from its current status." },
        { status: result.reason === "NOT_FOUND" ? 404 : 409 },
      );
    }

    void publishRoundEvent(
      "SALES_CLOSED",
      id,
      result.round.roundNumber,
      { drawStartedAt: result.round.drawStartedAt },
    ).catch((error) => console.error("Realtime publish failed:", error));

    return NextResponse.json({
      success: true,
      round: {
        id: result.round.id,
        roundNumber: result.round.roundNumber.toString(),
        status: result.round.status,
        drawStartedAt: result.round.drawStartedAt,
      },
    });
  } catch (error) {
    console.error("Close sales failed:", error);
    return NextResponse.json({ error: "Unable to close sales." }, { status: 500 });
  }
}
