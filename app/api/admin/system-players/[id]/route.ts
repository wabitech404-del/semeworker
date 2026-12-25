import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { prisma } from "@/lib/prisma";
import { RoundStatus } from "@/generated/prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(["OWNER"]);
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;

  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, isSystemPlayer: true },
  });
  if (!user || !user.isSystemPlayer) {
    return NextResponse.json({ error: "System player not found." }, { status: 404 });
  }

  // Safety: refuse to delete if the bot has cards in an active round.
  const activeCardCount = await prisma.bingoCard.count({
    where: {
      userId: id,
      round: {
        status: {
          in: [RoundStatus.SALES_OPEN, RoundStatus.DRAWING, RoundStatus.SETTLING, RoundStatus.PAUSED],
        },
      },
    },
  });
  if (activeCardCount > 0) {
    return NextResponse.json(
      { error: "Cannot delete: bot is playing in an active round." },
      { status: 409 },
    );
  }

  await prisma.user.update({
    where: { id },
    data: { status: "CLOSED" },
  });

  await prisma.auditLog.create({
    data: {
      adminId: auth.admin.id,
      action: "SYSTEM_PLAYER_CLOSED",
      entityType: "USER",
      entityId: id,
      severity: "WARNING",
    },
  });

  return NextResponse.json({ message: "System player closed." });
}