
import { NextRequest, NextResponse } from "next/server";

import { requireAdmin } from "@/lib/auth/admin";
import {
  markWithdrawalPaid,
  rejectWithdrawal,
} from "@/lib/finance/withdrawal-service";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}

function getServiceErrorResponse(error: unknown) {
  const message =
    error instanceof Error ? error.message : "";

  if (message === "Withdrawal not found.") {
    return jsonError(message, 404);
  }

  if (
    message === "This withdrawal has already been reviewed." ||
    message === "This withdrawal already has a financial operation." ||
    message === "A paid withdrawal cannot be rejected." ||
    message === "Wallet reservation is inconsistent. Do not pay this withdrawal." ||
    message === "Wallet reservation is inconsistent. Manual review required." ||
    message === "The player's MAIN wallet is unavailable." ||
    message === "Wallet changed. Please retry the payment confirmation." ||
    message === "Wallet changed. Please retry the rejection." ||
    message === "Withdrawal status changed. Payment was not confirmed." ||
    message === "Withdrawal status changed. Please retry."
  ) {
    return jsonError(message, 409);
  }

  if (
    message === "A rejection reason of up to 500 characters is required."
  ) {
    return jsonError(message, 400);
  }

  if (message === "Required active ETB ledger accounts are missing.") {
    return jsonError(
      "The required financial accounts are unavailable. Contact the system owner.",
      503,
    );
  }

  console.error("[ADMIN_WITHDRAWAL_ACTION_ERROR]", error);

  return jsonError(
    "Unable to process this withdrawal right now. Please try again.",
    500,
  );
}

export async function POST(
  request: NextRequest,
  context: RouteContext,
) {
  const auth = await requireAdmin(["OWNER", "FINANCE_ADMIN"]);

  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (!uuidPattern.test(id)) {
    return jsonError("Invalid withdrawal ID.", 400);
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return jsonError("Request body must contain valid JSON.", 400);
  }

  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body)
  ) {
    return jsonError("Invalid request body.", 400);
  }

  const payload = body as Record<string, unknown>;

  if (payload.action !== "PAID" && payload.action !== "REJECT") {
    return jsonError("Action must be PAID or REJECT.", 400);
  }

  try {
    if (payload.action === "PAID") {
      const result = await markWithdrawalPaid({
        withdrawalId: id,
        adminId: auth.admin.id,
      });

      return NextResponse.json(
        {
          message: "Withdrawal marked as paid.",
          withdrawal: result,
        },
        {
          headers: { "Cache-Control": "no-store" },
        },
      );
    }

    if (typeof payload.reason !== "string") {
      return jsonError("A rejection reason is required.", 400);
    }

    const reason = payload.reason.trim();

    if (!reason || reason.length > 500) {
      return jsonError(
        "A rejection reason of 1 to 500 characters is required.",
        400,
      );
    }

    const result = await rejectWithdrawal({
      withdrawalId: id,
      adminId: auth.admin.id,
      reason,
    });

    return NextResponse.json(
      {
        message: "Withdrawal rejected and reserved funds released.",
        withdrawal: result,
      },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    return getServiceErrorResponse(error);
  }
}
