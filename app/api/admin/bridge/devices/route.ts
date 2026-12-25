import "server-only";

import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// A device counts as "online" if it sent an event within this window.
const ONLINE_WINDOW_MS = 15 * 60 * 1000;

export async function GET() {
  const auth = await requireAdmin(["OWNER", "FINANCE_ADMIN"]);

  if (!auth.ok) return auth.response;

  const now = Date.now();

  try {
    const devices = await prisma.bridgeDevice.findMany({
      orderBy: [{ lastSeenAt: "desc" }, { registeredAt: "desc" }],
      select: {
        id: true,
        name: true,
        status: true,
        registeredAt: true,
        lastSeenAt: true,
        createdByAdminId: true,
      },
    });

    const items = devices.map((device) => {
      const lastSeenMs = device.lastSeenAt?.getTime() ?? null;
      const isOnline =
        lastSeenMs !== null && now - lastSeenMs <= ONLINE_WINDOW_MS;

      return {
        id: device.id,
        name: device.name,
        status: device.status,
        registeredAt: device.registeredAt.toISOString(),
        lastSeenAt: device.lastSeenAt?.toISOString() ?? null,
        isOnline,
        createdByAdminId: device.createdByAdminId,
      };
    });

    return NextResponse.json(
      {
        success: true,
        onlineCount: items.filter((d) => d.isOnline).length,
        totalCount: items.length,
        devices: items,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to list bridge devices:", error);
    return NextResponse.json(
      { error: "Unable to load bridge devices." },
      { status: 500 },
    );
  }
}