
import { NextRequest, NextResponse } from "next/server";
import { PaymentMethod } from "@/generated/prisma/client";
import { getCurrentPlayer } from "@/lib/auth/sessions";
import {
  createWithdrawalRequest,
  getPlayerWithdrawals,
} from "@/lib/finance/withdrawal-service";

export const runtime = "nodejs";

export async function GET() {
  const player = await getCurrentPlayer();

  if (!player) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 },
    );
  }

  const withdrawals = await getPlayerWithdrawals(player.id);

  return NextResponse.json({ withdrawals });
}

export async function POST(request: NextRequest) {
  const player = await getCurrentPlayer();

  if (!player) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 },
    );
  }

  if (player.status !== "ACTIVE") {
  return NextResponse.json(
    { error: "Your account cannot request withdrawals." },
    { status: 403 },
  );
}

  try {
    const body = await request.json();

    if (
      body.method !== PaymentMethod.TELEBIRR &&
      body.method !== PaymentMethod.CBE
    ) {
      return NextResponse.json(
        { error: "Select a valid withdrawal method." },
        { status: 400 },
      );
    }

    if (
      typeof body.amount !== "string" &&
      typeof body.amount !== "number"
    ) {
      return NextResponse.json(
        { error: "Enter a valid withdrawal amount." },
        { status: 400 },
      );
    }

    if (typeof body.destination !== "string") {
      return NextResponse.json(
        { error: "Enter your payment destination." },
        { status: 400 },
      );
    }

    const withdrawal = await createWithdrawalRequest({
      userId: player.id,
      method: body.method,
      amount: body.amount,
      destination: body.destination,
    });

    return NextResponse.json(
      {
        message: "Withdrawal request submitted.",
        withdrawal,
      },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to submit withdrawal.";

    return NextResponse.json({ error: message }, { status: 400 });
  }
}
