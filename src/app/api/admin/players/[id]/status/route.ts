
import { NextRequest, NextResponse } from "next/server";
import {
  AuditSeverity,
  Prisma,
  UserStatus,
} from "@/generated/prisma/client";
import { writeAuditLog } from "@/lib/audit/audit-log";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/admin";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const ALLOWED_STATUSES = Object.values(UserStatus);

export async function PATCH(
  request: NextRequest,
  { params }: RouteContext,
) {
  const auth = await requireAdmin(["OWNER", "SUPPORT_AGENT"]);

  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await params;

  if (!id) {
    return NextResponse.json(
      { error: "Player ID is required." },
      { status: 400 },
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 },
    );
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("status" in body) ||
    !("reason" in body)
  ) {
    return NextResponse.json(
      { error: "Status and reason are required." },
      { status: 400 },
    );
  }

  const requestedStatus = body.status;
  const reason =
    typeof body.reason === "string" ? body.reason.trim() : "";

  if (
    typeof requestedStatus !== "string" ||
    !ALLOWED_STATUSES.includes(requestedStatus as UserStatus)
  ) {
    return NextResponse.json(
      { error: "Invalid player status." },
      { status: 400 },
    );
  }

  if (reason.length < 5 || reason.length > 500) {
    return NextResponse.json(
      { error: "Reason must contain between 5 and 500 characters." },
      { status: 400 },
    );
  }

  const newStatus = requestedStatus as UserStatus;

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const player = await tx.user.findUnique({
          where: { id },
          select: {
            id: true,
            status: true,
          },
        });

        if (!player) {
          return { error: "NOT_FOUND" as const };
        }

        if (player.status === UserStatus.CLOSED) {
          return { error: "CLOSED_TERMINAL" as const };
        }

        if (player.status === newStatus) {
          return { error: "UNCHANGED" as const };
        }

        const updatedPlayer = await tx.user.update({
          where: { id },
          data: { status: newStatus },
          select: {
            id: true,
            status: true,
          },
        });

        // Suspended and closed players must not retain usable sessions.
        if (
          newStatus === UserStatus.SUSPENDED ||
          newStatus === UserStatus.CLOSED
        ) {
          await tx.playerSession.updateMany({
            where: {
              userId: id,
              revokedAt: null,
            },
            data: {
              revokedAt: new Date(),
            },
          });
        }

        const forwardedFor = request.headers.get("x-forwarded-for");
        const ipAddress =
          forwardedFor?.split(",")[0]?.trim() ||
          request.headers.get("x-real-ip") ||
          null;

        await writeAuditLog(
          {
            adminId: auth.admin.id,
            action: "PLAYER_STATUS_CHANGED",
            entityType: "USER",
            entityId: id,
            severity:
              newStatus === UserStatus.CLOSED
                ? AuditSeverity.CRITICAL
                : AuditSeverity.WARNING,
            ipAddress,
            details: {
              previousStatus: player.status,
              newStatus,
              reason,
            },
          },
          tx,
        );

        return {
          error: null,
          player: updatedPlayer,
          previousStatus: player.status,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );

    if (result.error === "NOT_FOUND") {
      return NextResponse.json(
        { error: "Player not found." },
        { status: 404 },
      );
    }

    if (result.error === "CLOSED_TERMINAL") {
      return NextResponse.json(
        { error: "A closed account cannot be reopened." },
        { status: 409 },
      );
    }

    if (result.error === "UNCHANGED") {
      return NextResponse.json(
        { error: "Player already has this status." },
        { status: 409 },
      );
    }

    return NextResponse.json({
      message: "Player status updated successfully.",
      player: result.player,
      previousStatus: result.previousStatus,
    });
  } catch (error) {
    console.error("Admin player status update error:", error);

    return NextResponse.json(
      { error: "Unable to update player status." },
      { status: 500 },
    );
  }
}
