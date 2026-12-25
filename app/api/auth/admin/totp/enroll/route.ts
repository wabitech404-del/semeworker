import "dotenv/config";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAdminPassword } from "@/lib/auth/passwords";
import {
  decryptTotpSecret,
  encryptTotpSecret,
  generateTotpSecret,
  generateTotpUri,
} from "@/lib/auth/totp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);

    if (
      !body ||
      typeof body.email !== "string" ||
      typeof body.password !== "string" ||
      body.email.length > 255 ||
      body.password.length > 128
    ) {
      return NextResponse.json(
        { error: "Invalid enrollment details." },
        { status: 400 },
      );
    }

    const email = body.email.trim().toLowerCase();

    const failures = await prisma.adminLoginAttempt.count({
      where: {
        identifier: email,
        succeeded: false,
        createdAt: { gte: new Date(Date.now() - WINDOW_MS) },
      },
    });

    if (failures >= MAX_ATTEMPTS) {
      return NextResponse.json(
        { error: "Too many attempts. Try again later." },
        { status: 429 },
      );
    }

    const admin = await prisma.adminUser.findUnique({
      where: { email },
      include: { twoFactor: true },
    });

    const valid =
      !!admin &&
      admin.isActive &&
      admin.role === "OWNER" &&
      !admin.twoFactorEnabled &&
      await verifyAdminPassword(admin.passwordHash, body.password);

    if (!valid || !admin) {
      await prisma.adminLoginAttempt.create({
        data: { identifier: email, succeeded: false },
      });

      return NextResponse.json(
        { error: "Owner credentials are invalid or enrollment is unavailable." },
        { status: 401 },
      );
    }

    if (admin.twoFactor?.enabledAt) {
      return NextResponse.json(
        { error: "Authenticator enrollment has already been completed." },
        { status: 409 },
      );
    }

    // Reuse a pending secret instead of replacing it on every request.
    const secret = admin.twoFactor
      ? decryptTotpSecret(admin.twoFactor.encryptedSecret)
      : generateTotpSecret();

    if (!admin.twoFactor) {
      await prisma.adminTwoFactor.create({
        data: {
          adminId: admin.id,
          encryptedSecret: encryptTotpSecret(secret),
          enabledAt: null,
        },
      });
    }

    await prisma.adminLoginAttempt.create({
      data: { identifier: email, succeeded: true },
    });

    return NextResponse.json({
      ok: true,
      secret,
      otpauthUrl: generateTotpUri(admin.email, secret),
    });
  } catch {
    return NextResponse.json(
      { error: "Could not start Owner enrollment." },
      { status: 500 },
    );
  }
}
