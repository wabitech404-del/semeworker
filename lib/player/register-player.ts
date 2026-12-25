import "server-only";

import { randomBytes } from "node:crypto";

import { prisma } from "@/lib/prisma";

interface RegisterPlayerInput {
  telegramUserId: string;
  firstName: string;
  lastName?: string | null;
  username?: string | null;
  language?: string | null;
  phoneNumber?: string | null;
  referralCode?: string | null;
}

async function generateUniqueReferralCode(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const code = randomBytes(3)
      .toString("hex")
      .toUpperCase();

    const existing = await tx.user.findUnique({
      where: {
        referralCode: code,
      },
      select: {
        id: true,
      },
    });

    if (!existing) {
      return code;
    }
  }

  throw new Error(
    "Unable to generate a unique referral code.",
  );
}

export async function registerOrUpdatePlayer(
  input: RegisterPlayerInput,
) {
  const firstName = input.firstName.trim();

  if (!input.telegramUserId || !firstName) {
    throw new Error("Player identity is incomplete.");
  }

  const normalizedReferralCode =
    input.referralCode?.trim().toUpperCase() || null;

  const normalizedPhone =
    input.phoneNumber?.trim() || null;

  return prisma.$transaction(async (tx) => {
    const existingUser = await tx.user.findUnique({
      where: {
        telegramUserId: input.telegramUserId,
      },
    });

    /*
     * EXISTING PLAYER
     */
    if (existingUser) {
      const referralCode =
        existingUser.referralCode ??
        await generateUniqueReferralCode(tx);

      const user = await tx.user.update({
        where: {
          id: existingUser.id,
        },
        data: {
          telegramUsername:
            input.username !== undefined
              ? input.username
              : undefined,

          firstName,

          lastName:
            input.lastName !== undefined
              ? input.lastName?.trim() || null
              : undefined,

          /*
           * VERY IMPORTANT:
           *
           * Do not replace an existing phone number with null.
           *
           * The Mini App does not receive the phone number.
           * The Telegram bot provides it separately.
           */
          phoneNumber:
            normalizedPhone !== null
              ? normalizedPhone
              : undefined,

          preferredLanguage:
            input.language === "am"
              ? "am"
              : input.language === "en"
                ? "en"
                : undefined,

          referralCode,
        },
      });

      /*
       * Repair missing wallets if necessary.
       */
      await tx.wallet.createMany({
        data: [
          {
            userId: user.id,
            type: "PLAY",
            currency: "ETB",
            balance: "0.00",
          },
          {
            userId: user.id,
            type: "MAIN",
            currency: "ETB",
            balance: "0.00",
          },
        ],
        skipDuplicates: true,
      });

      return user;
    }

    /*
     * NEW PLAYER
     */
    const referrer = normalizedReferralCode
      ? await tx.user.findUnique({
          where: {
            referralCode: normalizedReferralCode,
          },
          select: {
            id: true,
          },
        })
      : null;

    const referralCode =
      await generateUniqueReferralCode(tx);

    const user = await tx.user.create({
      data: {
        telegramUserId:
          input.telegramUserId,

        telegramUsername:
          input.username ?? null,

        firstName,

        lastName:
          input.lastName?.trim() || null,

        /*
         * New Telegram bot users will initially have null here.
         * The phone is filled when they press:
         * "Share Phone Number"
         */
        phoneNumber:
          normalizedPhone,

        preferredLanguage:
          input.language === "am"
            ? "am"
            : "en",

        referralCode,

        referredById:
          referrer?.id ?? null,

        wallets: {
          create: [
            {
              type: "PLAY",
              currency: "ETB",
              balance: "0.00",
            },
            {
              type: "MAIN",
              currency: "ETB",
              balance: "0.00",
            },
          ],
        },
      },
    });

    if (referrer) {
      await tx.referral.create({
        data: {
          referrerId: referrer.id,
          referredUserId: user.id,
          referralCode:
            normalizedReferralCode!,
          status: "PENDING",
        },
      });
    }

    return user;
  });
}