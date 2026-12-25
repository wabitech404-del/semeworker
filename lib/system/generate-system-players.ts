import "server-only";
import { randomBytes } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  randomEthiopianFirstName,
  randomEthiopianLastName,
  randomEthiopianPhone,
} from "./ethiopian-names";

const MAX_BATCH = 300;

async function generateUniqueReferralCode(
  tx: Prisma.TransactionClient,
): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const code = randomBytes(3).toString("hex").toUpperCase();
    const exists = await tx.user.findUnique({
      where: { referralCode: code },
      select: { id: true },
    });
    if (!exists) return code;
  }
  throw new Error("Unable to generate unique referral code.");
}

export async function generateSystemPlayers(input: {
  count: number;
  adminId: string;
  ipAddress: string | null;
}) {
  if (!Number.isInteger(input.count) || input.count < 1 || input.count > MAX_BATCH) {
    throw new Error(`Count must be an integer between 1 and ${MAX_BATCH}.`);
  }

  const created: { id: string; firstName: string | null; lastName: string | null; phoneNumber: string | null }[] = [];

  // One transaction per player keeps each insert lightweight and avoids
  // long-running serializable transactions.
  for (let i = 0; i < input.count; i++) {
    const firstName = randomEthiopianFirstName();
    const lastName = randomEthiopianLastName();
    const phoneNumber = randomEthiopianPhone();
    const telegramUserId = `sys_${randomBytes(16).toString("hex")}`;

    try {
      const user = await prisma.$transaction(async (tx) => {
        const referralCode = await generateUniqueReferralCode(tx);

        return tx.user.create({
          data: {
            telegramUserId,
            firstName,
            lastName,
            phoneNumber,
            preferredLanguage: "am",
            referralCode,
            isSystemPlayer: true,
            wallets: {
              create: [
                { type: "PLAY", currency: "ETB", balance: "0.00" },
                { type: "MAIN", currency: "ETB", balance: "0.00" },
              ],
            },
          },
          select: { id: true, firstName: true, lastName: true, phoneNumber: true },
        });
      });
      created.push(user);
    } catch (error) {
      // Collision on telegramUserId is virtually impossible (128-bit random).
      // If it happens, skip and continue.
      console.error("[generate-system-players] Skipped one player:", error);
    }
  }

  await prisma.auditLog.create({
    data: {
      adminId: input.adminId,
      action: "SYSTEM_PLAYERS_GENERATED",
      entityType: "USER",
      entityId: null,
      severity: "WARNING",
      ipAddress: input.ipAddress,
      details: {
        requested: input.count,
        created: created.length,
        sampleIds: created.slice(0, 5).map((u) => u.id),
        createdByAdminId: input.adminId,
      },
    },
  });

  return { requested: input.count, created: created.length };
}