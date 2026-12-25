import "server-only";
import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth/sessions";

type Role = "OWNER" | "FINANCE_ADMIN" | "GAME_MANAGER" | "SUPPORT_AGENT";

export async function requireAdmin(roles?: Role[]) {
  const admin = await getCurrentAdmin();

  if (!admin) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: "Authentication required." }, { status: 401 }),
    };
  }

  if (roles && !roles.includes(admin.role)) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: "Permission denied." }, { status: 403 }),
    };
  }

  return { ok: true as const, admin };
}