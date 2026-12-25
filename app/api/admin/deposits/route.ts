
import { NextRequest, NextResponse } from "next/server";
import { DepositStatus } from "@/generated/prisma/client";
import { requireAdmin } from "@/lib/auth/admin";
import { getAdminDeposits } from "@/lib/finance/deposit-service";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(["OWNER", "FINANCE_ADMIN"]);

  if (!auth.ok) return auth.response;

  const rawStatus = request.nextUrl.searchParams.get("status");

  if (
    rawStatus &&
    !Object.values(DepositStatus).includes(rawStatus as DepositStatus)
  ) {
    return NextResponse.json(
      { error: "Invalid deposit status." },
      { status: 400 },
    );
  }

  try {
    const deposits = await getAdminDeposits(
      rawStatus ? (rawStatus as DepositStatus) : undefined,
    );

    return NextResponse.json({ deposits });
  } catch {
    return NextResponse.json(
      { error: "Unable to retrieve deposits." },
      { status: 500 },
    );
  }
}
