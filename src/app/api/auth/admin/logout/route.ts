import { NextResponse } from "next/server";
import { logoutAdmin } from "@/lib/auth/sessions";

export const runtime = "nodejs";

export async function POST() {
  try {
    await logoutAdmin();

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Logout failed." },
      { status: 500 },
    );
  }
}