
import "server-only";

import {
  createHash,
  createPublicKey,
  verify,
} from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function normalizeText(
  value: unknown,
  maxLength: number,
): string | null {
  if (typeof value !== "string") return null;

  const normalized = value.trim();

  if (!normalized || normalized.length > maxLength) return null;

  return normalized;
}

function normalizePublicKey(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 4096) {
    return null;
  }

  const pem = value.trim();

  if (
    !pem.startsWith("-----BEGIN PUBLIC KEY-----") ||
    !pem.endsWith("-----END PUBLIC KEY-----")
  ) {
    return null;
  }

  try {
    const key = createPublicKey(pem);

    if (
      key.asymmetricKeyType !== "ec" ||
      key.asymmetricKeyDetails?.namedCurve !== "prime256v1"
    ) {
      return null;
    }

    return key.export({
      type: "spki",
      format: "pem",
    }).toString();
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 },
    );
  }

  const data = body as Record<string, unknown>;

  const pairingCode = normalizeText(data.pairingCode, 100);
  const deviceName = normalizeText(data.deviceName, 120);
  const publicKey = normalizePublicKey(data.publicKey);
  const signature = normalizeText(data.registrationSignature, 512);

  if (!pairingCode || !deviceName || !publicKey || !signature) {
    return NextResponse.json(
      {
        error:
          "A pairing code, device name, public key, and registration signature are required.",
      },
      { status: 400 },
    );
  }

  // Android SHA256withECDSA produces a DER-encoded signature.
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(signature)) {
    return NextResponse.json(
      { error: "Invalid registration signature." },
      { status: 400 },
    );
  }

  const registrationMessage = [
    "TENKIR_BRIDGE_REGISTER_V1",
    pairingCode,
    deviceName,
    sha256(publicKey),
  ].join("\n");

  let validSignature = false;

  try {
    validSignature = verify(
      "sha256",
      Buffer.from(registrationMessage, "utf8"),
      {
        key: publicKey,
        dsaEncoding: "der",
      },
      Buffer.from(signature, "base64"),
    );
  } catch {
    validSignature = false;
  }

  if (!validSignature) {
    return NextResponse.json(
      { error: "Device registration signature verification failed." },
      { status: 401 },
    );
  }

  const tokenHash = sha256(pairingCode);
  const now = new Date();

  try {
    const result = await prisma.$transaction(async (tx) => {
      const pairing = await tx.bridgePairingCode.findUnique({
        where: { tokenHash },
        select: {
          id: true,
          createdByAdminId: true,
          expiresAt: true,
          usedAt: true,
        },
      });

      if (
        !pairing ||
        pairing.usedAt ||
        pairing.expiresAt <= now
      ) {
        return { registered: false as const };
      }

      const claimed = await tx.bridgePairingCode.updateMany({
        where: {
          id: pairing.id,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });

      if (claimed.count !== 1) {
        return { registered: false as const };
      }

      const device = await tx.bridgeDevice.create({
        data: {
          name: deviceName,
          publicKey,
          createdByAdminId: pairing.createdByAdminId,
        },
        select: {
          id: true,
          name: true,
          status: true,
          registeredAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          adminId: pairing.createdByAdminId,
          action: "SMS_BRIDGE_DEVICE_REGISTERED",
          entityType: "BRIDGE_DEVICE",
          entityId: device.id,
          details: {
            deviceName: device.name,
            status: device.status,
            registeredAt: device.registeredAt.toISOString(),
          },
        },
      });

      return {
        registered: true as const,
        device,
      };
    });

    if (!result.registered) {
      return NextResponse.json(
        { error: "Pairing code is invalid, expired, or already used." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Android bridge device registered successfully.",
        device: result.device,
      },
      {
        headers: {
          "Cache-Control": "no-store",
          Pragma: "no-cache",
        },
      },
    );
  } catch (error) {
    console.error("Bridge device registration failed:", error);

    return NextResponse.json(
      { error: "Unable to register this bridge device." },
      { status: 500 },
    );
  }
}
