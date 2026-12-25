import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(request: NextRequest) {
  const { email, code } = await request.json();

  const record = await prisma.adminEmailOtp.findUnique({ where: { email } });

  if (!record) {
    return NextResponse.json({ error: "Code not found" }, { status: 400 });
  }

  if (record.code !== code) {
    return NextResponse.json({ error: "Incorrect code" }, { status: 401 });
  }

  if (new Date() > record.expiresAt) {
    return NextResponse.json({ error: "Code expired" }, { status: 401 });
  }

  // Code is valid! Delete it so it can't be used again
  await prisma.adminEmailOtp.delete({ where: { email } });

  // Optional: Mark 2FA as enabled for this admin in your DB
  await prisma.adminUser.update({
    where: { email },
    data: { twoFactorEnabled: true }, // Assuming you have this field
  });

  return NextResponse.json({ ok: true, message: "Login successful" });
}