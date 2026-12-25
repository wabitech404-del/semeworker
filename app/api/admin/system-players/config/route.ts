
import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";

import {
  getSystemPlayerConfig,
  updateSystemPlayerConfig,
  toggleSystemPlayersEnabled,
} from "@/lib/system/system-player-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function clientIp(req: NextRequest): string | null {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    null;

  return ip ? ip.slice(0, 64) : null;
}

/**
 * GET /api/admin/system-players/config
 *
 * Returns system player configuration.
 * Owner only.
 */
export async function GET() {
  const auth = await requireAdmin(["OWNER"]);
  if (!auth.ok) return auth.response;

  try {
    const config = await getSystemPlayerConfig();

    return NextResponse.json({
      config: {
        isEnabled: config.isEnabled,
        minPlayersPerRound: config.minPlayersPerRound,
        maxPlayersPerRound: config.maxPlayersPerRound,
        minCardsPerPlayer: config.minCardsPerPlayer,
        maxCardsPerPlayer: config.maxCardsPerPlayer,
        minRealPlayersThreshold: config.minRealPlayersThreshold,
        joinCheckDelayPercent: config.joinCheckDelayPercent,
        updatedByAdminId: config.updatedByAdminId,
        updatedAt: config.updatedAt,
      },
    });
  } catch (error) {
    console.error("[admin-system-players-config] GET failed:", error);

    return NextResponse.json(
      { error: "Unable to load configuration." },
      { status: 500 },
    );
  }
}

/**
 * PUT /api/admin/system-players/config
 *
 * Updates system player configuration.
 * Owner only.
 */
export async function PUT(req: NextRequest) {
  const auth = await requireAdmin(["OWNER"]);
  if (!auth.ok) return auth.response;

  let body: unknown;

  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body." },
      { status: 400 },
    );
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("minPlayersPerRound" in body) ||
    !("maxPlayersPerRound" in body) ||
    !("minCardsPerPlayer" in body) ||
    !("maxCardsPerPlayer" in body) ||
    !("minRealPlayersThreshold" in body) ||
    !("joinCheckDelayPercent" in body)
  ) {
    return NextResponse.json(
      { error: "All configuration fields are required." },
      { status: 400 },
    );
  }

  const b = body as Record<string, unknown>;

  const input = {
    minPlayersPerRound: Number(b.minPlayersPerRound),
    maxPlayersPerRound: Number(b.maxPlayersPerRound),
    minCardsPerPlayer: Number(b.minCardsPerPlayer),
    maxCardsPerPlayer: Number(b.maxCardsPerPlayer),
    minRealPlayersThreshold: Number(b.minRealPlayersThreshold),
    joinCheckDelayPercent: Number(b.joinCheckDelayPercent),
  };

  try {
    const updated = await updateSystemPlayerConfig({
      ...input,
      adminId: auth.admin.id,
      ipAddress: clientIp(req),
    });

    return NextResponse.json({
      message: "System player configuration updated.",
      config: {
        isEnabled: updated.isEnabled,
        minPlayersPerRound: updated.minPlayersPerRound,
        maxPlayersPerRound: updated.maxPlayersPerRound,
        minCardsPerPlayer: updated.minCardsPerPlayer,
        maxCardsPerPlayer: updated.maxCardsPerPlayer,
        minRealPlayersThreshold: updated.minRealPlayersThreshold,
        joinCheckDelayPercent: updated.joinCheckDelayPercent,
        updatedByAdminId: updated.updatedByAdminId,
        updatedAt: updated.updatedAt,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to update configuration.";

    return NextResponse.json(
      { error: message },
      { status: 400 },
    );
  }
}

/**
 * PATCH /api/admin/system-players/config
 *
 * Kill-switch: enables or disables system players immediately.
 * Owner only.
 *
 * Body: { "isEnabled": true | false }
 */
export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(["OWNER"]);
  if (!auth.ok) return auth.response;

  let body: unknown;

  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body." },
      { status: 400 },
    );
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("isEnabled" in body) ||
    typeof (body as { isEnabled: unknown }).isEnabled !== "boolean"
  ) {
    return NextResponse.json(
      { error: "The isEnabled field must be a boolean." },
      { status: 400 },
    );
  }

  const isEnabled = (body as { isEnabled: boolean }).isEnabled;

  try {
    const updated = await toggleSystemPlayersEnabled({
      isEnabled,
      adminId: auth.admin.id,
      ipAddress: clientIp(req),
    });

    return NextResponse.json({
      message: isEnabled
        ? "System players enabled."
        : "System players disabled.",
      config: {
        isEnabled: updated.isEnabled,
        minPlayersPerRound: updated.minPlayersPerRound,
        maxPlayersPerRound: updated.maxPlayersPerRound,
        minCardsPerPlayer: updated.minCardsPerPlayer,
        maxCardsPerPlayer: updated.maxCardsPerPlayer,
        minRealPlayersThreshold: updated.minRealPlayersThreshold,
        joinCheckDelayPercent: updated.joinCheckDelayPercent,
        updatedByAdminId: updated.updatedByAdminId,
        updatedAt: updated.updatedAt,
      },
    });
  } catch (error) {
    console.error(
      "[admin-system-players-config] PATCH failed:",
      error,
    );

    return NextResponse.json(
      { error: "Unable to update system player status." },
      { status: 500 },
    );
  }
}
