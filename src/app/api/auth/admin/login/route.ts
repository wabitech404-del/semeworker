import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAdminPassword } from "@/lib/auth/passwords";
import { createAdminSession } from "@/lib/auth/sessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    if (
      typeof body.email !== "string" ||
      typeof body.password !== "string" ||
      body.email.length > 255 ||
      body.password.length > 128
    ) {
      return NextResponse.json({ error: "Invalid login details." }, { status: 400 });
    }

    const email = body.email.trim().toLowerCase();
    
    // 1. Rate Limiting Check
    const recentFailures = await prisma.adminLoginAttempt.count({
      where: {
        identifier: email,
        succeeded: false,
        createdAt: { gte: new Date(Date.now() - 15 * 60 * 1000) },
      },
    });

    if (recentFailures >= 8) {
      return NextResponse.json({ error: "Too many attempts. Try later." }, { status: 429 });
    }

    // 2. Find Admin & Verify Password
    const admin = await prisma.adminUser.findUnique({
      where: { email },
    });

    const valid = !!admin && admin.isActive &&
      await verifyAdminPassword(admin.passwordHash, body.password);

    if (!valid || !admin) {
      await prisma.adminLoginAttempt.create({
        data: { identifier: email, succeeded: false },
      });
      return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
    }

    // 3. Handle Owner 2FA (Email OTP Logic)
    if (admin.role === "OWNER") {
      // Check if a 6-digit code was provided
      if (typeof body.totpCode !== "string" || !/^\d{6}$/.test(body.totpCode)) {
        return NextResponse.json({ error: "A 6-digit email verification code is required." }, { status: 400 });
      }

      // Fetch the OTP record from the database
      const otpRecord = await prisma.adminEmailOtp.findUnique({
        where: { email: admin.email }
      });

      // Verify the code matches and hasn't expired
      if (!otpRecord || otpRecord.code !== body.totpCode) {
        await prisma.adminLoginAttempt.create({
          data: { identifier: email, succeeded: false },
        });
        return NextResponse.json({ error: "Invalid email verification code." }, { status: 401 });
      }

      if (new Date() > otpRecord.expiresAt) {
        await prisma.adminLoginAttempt.create({
          data: { identifier: email, succeeded: false },
        });
        return NextResponse.json({ error: "Verification code has expired. Please request a new one." }, { status: 401 });
      }

      // Success! Delete the code so it can't be reused
      await prisma.adminEmailOtp.delete({
        where: { email: admin.email }
      });
    }

    // 4. Success - Log attempt and create session
    await prisma.adminLoginAttempt.create({
      data: { identifier: email, succeeded: true },
    });
    await createAdminSession(admin.id);

    return NextResponse.json({
      ok: true,
      admin: { id: admin.id, email: admin.email, role: admin.role },
    });
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json({ error: "Admin sign-in failed." }, { status: 500 });
  }
}