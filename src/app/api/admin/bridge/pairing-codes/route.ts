import "server-only";

import { randomBytes, createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAIRING_CODE_LIFETIME_MS = 10 * 60 * 1000;

function hashPairingCode(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export async function POST() {
  const auth = await requireAdmin(["OWNER"]);

  if (!auth.ok) {
    return auth.response;
  }

  try {
    const pairingCode = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + PAIRING_CODE_LIFETIME_MS);

    await prisma.$transaction(async (tx) => {
      // Expire unused pairing codes belonging to this administrator.
      await tx.bridgePairingCode.updateMany({
        where: {
          createdByAdminId: auth.admin.id,
          usedAt: null,
          expiresAt: { lte: new Date() },
        },
        data: {
          usedAt: new Date(),
        },
      });

      await tx.bridgePairingCode.create({
        data: {
          tokenHash: hashPairingCode(pairingCode),
          createdByAdminId: auth.admin.id,
          expiresAt,
        },
      });

      await tx.auditLog.create({
        data: {
          adminId: auth.admin.id,
          action: "SMS_BRIDGE_PAIRING_CODE_CREATED",
          entityType: "BRIDGE_PAIRING_CODE",
          details: {
            expiresAt: expiresAt.toISOString(),
            lifetimeMinutes: 10,
          },
        },
      });
    });

    return NextResponse.json(
      {
        message: "Pairing code created. It can only be used once.",
        pairingCode,
        expiresAt: expiresAt.toISOString(),
      },
      {
        headers: {
          "Cache-Control": "no-store",
          Pragma: "no-cache",
        },
      },
    );
  } catch (error) {
    console.error("Bridge pairing-code creation failed:", error);

    return NextResponse.json(
      { error: "Unable to create a bridge pairing code." },
      { status: 500 },
    );
  }
}