import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentPlayer } from "@/lib/auth/sessions";

export const runtime = "nodejs";

export async function GET() {
  try {
    const player = await getCurrentPlayer();

    if (!player) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    const accounts = await prisma.paymentAccountConfig.findMany({
      where: { isEnabled: true },
      orderBy: { method: "asc" },
      select: {
        method: true,
        accountName: true,
        accountNumber: true,
        instructions: true,
        verificationMode: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({ accounts });
  } catch (error) {
    console.error("Player payment accounts GET error:", error);

    return NextResponse.json(
      { error: "Unable to load payment instructions." },
      { status: 500 },
    );
  }
}