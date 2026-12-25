
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import {
  approveDeposit,
  rejectDeposit,
} from "@/lib/finance/deposit-service";

export const runtime = "nodejs";

type Context = {
  params: Promise<{ id: string }>;
};

export async function POST(request: NextRequest, context: Context) {
  const auth = await requireAdmin(["OWNER", "FINANCE_ADMIN"]);

  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const body = await request.json();

    if (body.action === "APPROVE") {
      const result = await approveDeposit({
        depositId: id,
        adminId: auth.admin.id,
      });

      return NextResponse.json({
        message: "Deposit approved and PLAY wallet credited.",
        result,
      });
    }

    if (body.action === "REJECT") {
      if (typeof body.reason !== "string") {
        return NextResponse.json(
          { error: "A rejection reason is required." },
          { status: 400 },
        );
      }

      const result = await rejectDeposit({
        depositId: id,
        adminId: auth.admin.id,
        reason: body.reason,
      });

      return NextResponse.json({
        message: "Deposit rejected.",
        result,
      });
    }

    return NextResponse.json(
      { error: "Action must be APPROVE or REJECT." },
      { status: 400 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to process deposit.";

    return NextResponse.json({ error: message }, { status: 400 });
  }
}
