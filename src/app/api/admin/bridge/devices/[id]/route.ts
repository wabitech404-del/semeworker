import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { BridgeDeviceStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f-]{36}$/i;

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(["OWNER", "FINANCE_ADMIN"]);
  if (!auth.ok) return auth.response;

  const { id } = await params;

  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid device id." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const data = body as Record<string, unknown>;
  const action = data.action;

  if (action !== "disconnect" && action !== "reconnect") {
    return NextResponse.json(
      { error: "Action must be 'disconnect' or 'reconnect'." },
      { status: 400 },
    );
  }

  const device = await prisma.bridgeDevice.findUnique({
    where: { id },
    select: { id: true, name: true, status: true },
  });

  if (!device) {
    return NextResponse.json(
      { error: "Device not found." },
      { status: 404 },
    );
  }

  const nextStatus: BridgeDeviceStatus =
    action === "disconnect"
      ? BridgeDeviceStatus.REVOKED
      : BridgeDeviceStatus.ACTIVE;

  const nextRevokedAt =
    action === "disconnect" ? new Date() : null;

  try {
    const updated = await prisma.bridgeDevice.update({
      where: { id },
      data: {
        status: nextStatus,
        revokedAt: nextRevokedAt,
      },
      select: {
        id: true,
        name: true,
        status: true,
        revokedAt: true,
        registeredAt: true,
        lastSeenAt: true,
      },
    });

    // Best-effort audit log — shape of `auth` beyond `.ok` is unknown,
    // so we look for an admin id defensively and skip if absent.
    try {
      const adminId = (
        auth as unknown as { admin?: { id?: string } }
      ).admin?.id;

      if (adminId) {
        await prisma.auditLog.create({
          data: {
            adminId,
            action:
              action === "disconnect"
                ? "SMS_BRIDGE_DEVICE_REVOKED"
                : "SMS_BRIDGE_DEVICE_REACTIVATED",
            entityType: "BRIDGE_DEVICE",
            entityId: id,
            details: {
              deviceName: device.name,
              previousStatus: device.status,
              newStatus: nextStatus,
            },
          },
        });
      }
    } catch (auditErr) {
      console.error("Audit log failed (non-fatal):", auditErr);
    }

    return NextResponse.json({ success: true, device: updated });
  } catch (error) {
    console.error("Bridge device update failed:", error);
    return NextResponse.json(
      { error: "Unable to update device." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  // Deleting a device is stricter than revoking — OWNER only.
  const auth = await requireAdmin(["OWNER"]);
  if (!auth.ok) return auth.response;

  const { id } = await params;

  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid device id." }, { status: 400 });
  }

  const device = await prisma.bridgeDevice.findUnique({
    where: { id },
    select: { id: true, name: true },
  });

  if (!device) {
    return NextResponse.json(
      { error: "Device not found." },
      { status: 404 },
    );
  }

  try {
    await prisma.$transaction(async (tx) => {
      // Only BridgeRequestNonce has a FK to BridgeDevice in your schema.
      await tx.bridgeRequestNonce.deleteMany({ where: { deviceId: id } });
      await tx.bridgeDevice.delete({ where: { id } });

      try {
        const adminId = (
          auth as unknown as { admin?: { id?: string } }
        ).admin?.id;

        if (adminId) {
          await tx.auditLog.create({
            data: {
              adminId,
              action: "SMS_BRIDGE_DEVICE_DELETED",
              entityType: "BRIDGE_DEVICE",
              entityId: id,
              details: { deviceName: device.name },
            },
          });
        }
      } catch (auditErr) {
        console.error("Audit log failed (non-fatal):", auditErr);
      }
    });

    return NextResponse.json({ success: true, deleted: true });
  } catch (error) {
    console.error("Bridge device deletion failed:", error);
    return NextResponse.json(
      { error: "Unable to delete device." },
      { status: 500 },
    );
  }
}