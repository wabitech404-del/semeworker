import { NextResponse } from "next/server";
import { getCurrentAdmin, getCurrentPlayer } from "@/lib/auth/sessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const [player, admin] = await Promise.all([getCurrentPlayer(), getCurrentAdmin()]);
  return NextResponse.json({
    player: player ? { id: player.id, status: player.status } : null,
    admin: admin ? { id: admin.id, email: admin.email, role: admin.role } : null,
  });
}