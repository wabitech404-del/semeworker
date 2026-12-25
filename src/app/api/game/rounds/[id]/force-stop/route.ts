import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const reason = body?.reason as string | undefined;

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: "Invalid round ID." }, { status: 400 });
  }

  try {
    // Only stop if currently DRAWING
    const round = await prisma.gameRound.findUnique({ where: { id }, select: { status: true } });
    if (!round || round.status !== "DRAWING") {
      return NextResponse.json({ success: false, skipped: true }, { status: 200 });
    }

    // Mark as settling; your settlement worker should pick it up.
    // If you have a round-control-service function, call it here instead.
    await prisma.gameRound.update({
      where: { id },
      data: { status: "SETTLING" },
    });

    return NextResponse.json({ success: true, reason: reason ?? "force-stop" });
  } catch (error) {
    console.error("Force-stop failed:", error);
    return NextResponse.json({ error: "Unable to stop round." }, { status: 500 });
  }
}