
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
    const result = await controlRound(id, "OPEN_SALES");

    if (!result.ok) {
      return NextResponse.json(
        { error: result.reason === "NOT_FOUND" ? "Round not found." : "Round cannot be opened from its current status." },
        { status: result.reason === "NOT_FOUND" ? 404 : 409 },
      );
    }

    void publishRoundEvent(
      "SALES_OPENED",
      id,
      result.round.roundNumber,
      { salesClosesAt: result.round.salesClosesAt },
    ).catch((error) => console.error("Realtime publish failed:", error));

    return NextResponse.json({
      success: true,
      round: {
        id: result.round.id,
        roundNumber: result.round.roundNumber.toString(),
        status: result.round.status,
        salesOpensAt: result.round.salesOpensAt,
        salesClosesAt: result.round.salesClosesAt,
      },
    });
  } catch (error) {
    const expectedErrors = [
      "ROUND_NOT_FOUND",
      "ROUND_MUST_BE_SCHEDULED",
      "PRIZE_SNAPSHOT_ALREADY_EXISTS",
      "NO_ACTIVE_PRIZE_RANKS",
      "PRIZE_ALLOCATIONS_MUST_TOTAL_100",
      "INVALID_SALES_DURATION",
    ];

    if (
      error instanceof Error &&
      (
        expectedErrors.includes(error.message) ||
        error.message.startsWith("PRIZE_RANK_HAS_NO_PATTERNS:") ||
        error.message.startsWith("INVALID_PRIZE_ALLOCATION:") ||
        error.message.startsWith("DUPLICATE_PRIZE_PATTERN:")
      )
    ) {
      return NextResponse.json(
        { error: error.message },
        { status: 409 },
      );
    }

    console.error("Open sales failed:", error);

    return NextResponse.json(
      { error: "Unable to open sales." },
      { status: 500 },
    );
  }
}
