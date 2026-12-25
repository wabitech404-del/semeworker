
import { NextRequest, NextResponse } from "next/server";
import { WithdrawalStatus } from "@/generated/prisma/client";

import { requireAdmin } from "@/lib/auth/admin";
import { getAdminWithdrawals } from "@/lib/finance/withdrawal-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const validStatuses = Object.values(WithdrawalStatus);

function parsePositiveInteger(
  value: string | null,
  fallback: number,
  maximum: number,
) {
  if (value === null) return fallback;

  if (!/^\d+$/.test(value)) return null;

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    return null;
  }

  return parsed;
}

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(["OWNER", "FINANCE_ADMIN"]);

  if (!auth.ok) {
    return auth.response;
  }

  try {
    const params = request.nextUrl.searchParams;

    const statusValue = params.get("status");
    const search = params.get("search")?.trim() ?? "";

    if (
      statusValue &&
      !validStatuses.includes(statusValue as WithdrawalStatus)
    ) {
      return NextResponse.json(
        { error: "Invalid withdrawal status." },
        {
          status: 400,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }

    if (search.length > 100) {
      return NextResponse.json(
        { error: "Search text cannot exceed 100 characters." },
        {
          status: 400,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }

    const page = parsePositiveInteger(
      params.get("page"),
      1,
      1_000_000,
    );

    const limit = parsePositiveInteger(
      params.get("limit"),
      100,
      100,
    );

    if (page === null || limit === null) {
      return NextResponse.json(
        { error: "Invalid pagination parameters." },
        {
          status: 400,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }

    const result = await getAdminWithdrawals({
      status: statusValue
        ? (statusValue as WithdrawalStatus)
        : undefined,
      search,
      page,
      limit,
    });

    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[ADMIN_WITHDRAWALS_GET_ERROR]", error);

    return NextResponse.json(
      { error: "Unable to load withdrawal requests. Please try again." },
      {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
