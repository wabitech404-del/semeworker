
import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CONTROL_ID = "global";

function getClientIp(request: NextRequest): string | null {
  const forwardedFor = request.headers.get("x-forwarded-for");

  const ip =
    forwardedFor?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    null;

  return ip ? ip.slice(0, 64) : null;
}

function automationResponse(control: {
  id: string;
  isEnabled: boolean;
  updatedByAdminId: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    automation: {
      enabled: control.isEnabled,
      updatedByAdminId: control.updatedByAdminId,
      createdAt: control.createdAt,
      updatedAt: control.updatedAt,
    },
  };
}

/**
 * GET /api/admin/game-automation
 *
 * Returns the persistent automatic-round setting.
 * Owner only.
 */
export async function GET() {
  const auth = await requireAdmin(["OWNER"]);

  if (!auth.ok) {
    return auth.response;
  }

  try {
    const control = await prisma.gameAutomationControl.upsert({
      where: {
        id: CONTROL_ID,
      },
      update: {},
      create: {
        id: CONTROL_ID,
        isEnabled: false,
      },
    });

    return NextResponse.json(automationResponse(control));
  } catch (error) {
    console.error("[admin-game-automation] GET failed:", error);

    return NextResponse.json(
      { error: "Unable to load game automation settings." },
      { status: 500 },
    );
  }
}

/**
 * PUT /api/admin/game-automation
 *
 * Enables or disables automatic future rounds.
 * Owner only.
 *
 * Expected body:
 * { "enabled": true }
 */
export async function PUT(request: NextRequest) {
  const auth = await requireAdmin(["OWNER"]);

  if (!auth.ok) {
    return auth.response;
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("enabled" in body) ||
    typeof body.enabled !== "boolean"
  ) {
    return NextResponse.json(
      { error: "The enabled field must be a boolean." },
      { status: 400 },
    );
  }

  const enabled = body.enabled;
  const adminId = auth.admin.id;
  const ipAddress = getClientIp(request);

  try {
    const control = await prisma.$transaction(async (tx) => {
      const existing = await tx.gameAutomationControl.findUnique({
        where: {
          id: CONTROL_ID,
        },
      });

      if (existing?.isEnabled === enabled) {
        return existing;
      }

      const updated = await tx.gameAutomationControl.upsert({
        where: {
          id: CONTROL_ID,
        },
        update: {
          isEnabled: enabled,
          updatedByAdminId: adminId,
        },
        create: {
          id: CONTROL_ID,
          isEnabled: enabled,
          updatedByAdminId: adminId,
        },
      });

      await tx.auditLog.create({
        data: {
          adminId,
          action: enabled
            ? "GAME_AUTOMATION_ENABLED"
            : "GAME_AUTOMATION_DISABLED",
          entityType: "GAME_AUTOMATION_CONTROL",
          entityId: CONTROL_ID,
          severity: "WARNING",
          ipAddress,
          details: {
            previousEnabled: existing?.isEnabled ?? false,
            newEnabled: enabled,
            changedByAdminId: adminId,
          },
        },
      });

      return updated;
    });

    return NextResponse.json({
      message: enabled
        ? "Automatic future rounds enabled."
        : "Automatic future rounds disabled.",
      ...automationResponse(control),
    });
  } catch (error) {
    console.error("[admin-game-automation] PUT failed:", error);

    return NextResponse.json(
      { error: "Unable to update game automation settings." },
      { status: 500 },
    );
  }
}
