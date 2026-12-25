
import "dotenv/config";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAdminPassword } from "@/lib/auth/passwords";
import {
  decryptTotpSecret,
  verifyTotpCode,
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
      typeof body.code !== "string" ||
      body.email.length > 255 ||
      body.password.length > 128 ||
      !/^\d{6}$/.test(body.code)
    ) {
      return NextResponse.json(
        { error: "Invalid verification details." },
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

    if (!valid || !admin || !admin.twoFactor || admin.twoFactor.enabledAt) {
      await prisma.adminLoginAttempt.create({
        data: { identifier: email, succeeded: false },
      });

      return NextResponse.json(
        { error: "Owner enrollment could not be verified." },
        { status: 401 },
      );
    }

    const secret = decryptTotpSecret(admin.twoFactor.encryptedSecret);

    if (!verifyTotpCode(secret, body.code)) {
      await prisma.adminLoginAttempt.create({
        data: { identifier: email, succeeded: false },
      });

      return NextResponse.json(
        { error: "Authenticator code is incorrect." },
        { status: 401 },
      );
    }

    await prisma.$transaction(async (tx) => {
      const updated = await tx.adminTwoFactor.updateMany({
        where: {
          id: admin.twoFactor!.id,
          enabledAt: null,
        },
        data: {
          enabledAt: new Date(),
        },
      });

      if (updated.count !== 1) {
        throw new Error("Enrollment has already been completed.");
      }

      await tx.adminUser.update({
        where: { id: admin.id },
        data: { twoFactorEnabled: true },
      });

      await tx.adminLoginAttempt.create({
        data: { identifier: email, succeeded: true },
      });
    });

    return NextResponse.json({
      ok: true,
      message: "Owner two-factor authentication is enabled. You can now sign in.",
    });
  } catch {
    return NextResponse.json(
      { error: "Could not complete Owner enrollment." },
      { status: 500 },
    );
  }
}
