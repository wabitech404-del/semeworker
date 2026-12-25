
import { NextResponse } from "next/server";

import { getCurrentPlayer } from "@/lib/auth/sessions";
import {
  PromoRedemptionError,
  redeemPromoCode,
} from "@/lib/finance/promo-service";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    // Require an authenticated player.
    const player = await getCurrentPlayer();

    if (!player) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    // Parse and validate the request body.
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body. Please send valid JSON." },
        { status: 400 },
      );
    }

    if (
      typeof body !== "object" ||
      body === null ||
      !("code" in body) ||
      typeof body.code !== "string"
    ) {
      return NextResponse.json(
        { error: "Please provide a promo code." },
        { status: 400 },
      );
    }

    // Redeem the code. The service creates a PENDING redemption;
    // the reward is credited later after its qualifying action.
    const result = await redeemPromoCode(player.id, body.code);

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof PromoRedemptionError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }

    console.error("Player promo redemption API error:", error);

    return NextResponse.json(
      { error: "Unable to redeem this promo code. Please try again." },
      { status: 500 },
    );
  }
}
