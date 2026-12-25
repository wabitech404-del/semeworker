import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { generateSystemPlayers } from "@/lib/system/generate-system-players";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function clientIp(req: NextRequest): string | null {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    null;
  return ip ? ip.slice(0, 64) : null;
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(["OWNER"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (typeof body !== "object" || body === null || !("count" in body)) {
    return NextResponse.json({ error: "The count field is required." }, { status: 400 });
  }
  const count = Number((body as { count: unknown }).count);
  if (!Number.isInteger(count) || count < 1) {
    return NextResponse.json({ error: "Count must be a positive integer." }, { status: 400 });
  }

  try {
    const result = await generateSystemPlayers({
      count,
      adminId: auth.admin.id,
      ipAddress: clientIp(req),
    });
    return NextResponse.json({
      message: `Generated ${result.created} of ${result.requested} system players.`,
      ...result,
    }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to generate players.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}