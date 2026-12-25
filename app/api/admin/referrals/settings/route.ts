
import "server-only";

import { NextRequest, NextResponse } from "next/server";
import {
  Prisma,
  RewardWalletType,
} from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/admin";
import { processAllQualifiedReferralRewards } from "@/lib/finance/referral-service";

export const runtime = "nodejs";

type ReferralSettingsInput = {
  isEnabled: boolean;
  referrerRewardEnabled: boolean;
  referrerRewardAmount: string;
  referrerWalletType: RewardWalletType;
  referredPlayerRewardEnabled: boolean;
  referredPlayerRewardAmount: string;
  referredPlayerWalletType: RewardWalletType;
  minQualifyingDeposit: string;
};

function parseMoney(
  value: unknown,
  allowZero: boolean,
  maxValue = 1_000_000,
): Prisma.Decimal | null {
  if (typeof value !== "string" && typeof value !== "number") {
    return null;
  }

  const text = String(value).trim();

  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    return null;
  }

  const amount = new Prisma.Decimal(text);

  if (
    !amount.isFinite() ||
    (allowZero ? amount.lt(0) : amount.lte(0)) ||
    amount.gt(maxValue)
  ) {
    return null;
  }

  return amount;
}

function isWalletType(value: unknown): value is RewardWalletType {
  return (
    value === RewardWalletType.PLAY ||
    value === RewardWalletType.MAIN
  );
}

function validateSettings(
  data: Record<string, unknown>,
): ReferralSettingsInput | null {
  const booleanFields = [
    "isEnabled",
    "referrerRewardEnabled",
    "referredPlayerRewardEnabled",
  ] as const;

  if (
    booleanFields.some(
      (field) => typeof data[field] !== "boolean",
    )
  ) {
    return null;
  }

  const referrerRewardAmount = parseMoney(
    data.referrerRewardAmount,
    true,
  );

  const referredPlayerRewardAmount = parseMoney(
    data.referredPlayerRewardAmount,
    true,
  );

  const minQualifyingDeposit = parseMoney(
    data.minQualifyingDeposit,
    false,
  );

  if (
    !referrerRewardAmount ||
    !referredPlayerRewardAmount ||
    !minQualifyingDeposit ||
    !isWalletType(data.referrerWalletType) ||
    !isWalletType(data.referredPlayerWalletType)
  ) {
    return null;
  }

  const referrerRewardEnabled =
    data.referrerRewardEnabled as boolean;

  const referredPlayerRewardEnabled =
    data.referredPlayerRewardEnabled as boolean;

  if (
    (referrerRewardEnabled && referrerRewardAmount.lte(0)) ||
    (referredPlayerRewardEnabled &&
      referredPlayerRewardAmount.lte(0))
  ) {
    return null;
  }

  return {
    isEnabled: data.isEnabled as boolean,
    referrerRewardEnabled,
    referrerRewardAmount: referrerRewardAmount.toString(),
    referrerWalletType: data.referrerWalletType,
    referredPlayerRewardEnabled,
    referredPlayerRewardAmount:
      referredPlayerRewardAmount.toString(),
    referredPlayerWalletType: data.referredPlayerWalletType,
    minQualifyingDeposit: minQualifyingDeposit.toString(),
  };
}

function serializeSettings(settings: {
  id: string;
  isEnabled: boolean;
  referrerRewardEnabled: boolean;
  referrerRewardAmount: Prisma.Decimal;
  referrerWalletType: RewardWalletType;
  referredPlayerRewardEnabled: boolean;
  referredPlayerRewardAmount: Prisma.Decimal;
  referredPlayerWalletType: RewardWalletType;
  minQualifyingDeposit: Prisma.Decimal;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: settings.id,
    isEnabled: settings.isEnabled,
    referrerRewardEnabled: settings.referrerRewardEnabled,
    referrerRewardAmount:
      settings.referrerRewardAmount.toString(),
    referrerWalletType: settings.referrerWalletType,
    referredPlayerRewardEnabled:
      settings.referredPlayerRewardEnabled,
    referredPlayerRewardAmount:
      settings.referredPlayerRewardAmount.toString(),
    referredPlayerWalletType:
      settings.referredPlayerWalletType,
    minQualifyingDeposit:
      settings.minQualifyingDeposit.toString(),
    createdAt: settings.createdAt,
    updatedAt: settings.updatedAt,
  };
}

export async function GET() {
  const auth = await requireAdmin(["OWNER"]);

  if (!auth.ok) return auth.response;

  try {
    const settings = await prisma.referralSettings.upsert({
      where: { id: "global" },
      update: {},
      create: { id: "global" },
    });

    return NextResponse.json({
      settings: serializeSettings(settings),
    });
  } catch (error) {
    console.error("REFERRAL_SETTINGS_LOAD_ERROR", error);

    return NextResponse.json(
      { error: "Unable to load referral settings." },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  const auth = await requireAdmin(["OWNER"]);

  if (!auth.ok) return auth.response;

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 },
    );
  }

  const settings = validateSettings(
    body as Record<string, unknown>,
  );

  if (!settings) {
    return NextResponse.json(
      {
        error:
          "Invalid referral settings. Check reward amounts, wallet types, minimum qualifying deposit, and enabled reward amounts.",
      },
      { status: 400 },
    );
  }

  try {
    const savedSettings = await prisma.$transaction(
      async (tx) => {
        const before = await tx.referralSettings.findUnique({
          where: { id: "global" },
        });

        const saved = await tx.referralSettings.upsert({
          where: { id: "global" },
          update: {
            isEnabled: settings.isEnabled,
            referrerRewardEnabled:
              settings.referrerRewardEnabled,
            referrerRewardAmount: new Prisma.Decimal(
              settings.referrerRewardAmount,
            ),
            referrerWalletType: settings.referrerWalletType,
            referredPlayerRewardEnabled:
              settings.referredPlayerRewardEnabled,
            referredPlayerRewardAmount: new Prisma.Decimal(
              settings.referredPlayerRewardAmount,
            ),
            referredPlayerWalletType:
              settings.referredPlayerWalletType,
            minQualifyingDeposit: new Prisma.Decimal(
              settings.minQualifyingDeposit,
            ),
          },
          create: {
            id: "global",
            isEnabled: settings.isEnabled,
            referrerRewardEnabled:
              settings.referrerRewardEnabled,
            referrerRewardAmount: new Prisma.Decimal(
              settings.referrerRewardAmount,
            ),
            referrerWalletType: settings.referrerWalletType,
            referredPlayerRewardEnabled:
              settings.referredPlayerRewardEnabled,
            referredPlayerRewardAmount: new Prisma.Decimal(
              settings.referredPlayerRewardAmount,
            ),
            referredPlayerWalletType:
              settings.referredPlayerWalletType,
            minQualifyingDeposit: new Prisma.Decimal(
              settings.minQualifyingDeposit,
            ),
          },
        });

        await tx.auditLog.create({
          data: {
            adminId: auth.admin.id,
            action: "REFERRAL_SETTINGS_UPDATED",
            entityType: "REFERRAL_SETTINGS",
            entityId: saved.id,
            details: {
              before: before
                ? serializeSettings(before)
                : null,
              after: serializeSettings(saved),
            },
          },
        });

        return saved;
      },
      {
        isolationLevel:
          Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 5000,
        timeout: 10000,
      },
    );

    let rewardProcessing:
      | {
          status: "COMPLETED";
          result: Awaited<
            ReturnType<typeof processAllQualifiedReferralRewards>
          >;
        }
      | {
          status: "NOT_RUN";
          reason: string;
        }
      | {
          status: "FAILED";
          reason: string;
        };

    if (savedSettings.isEnabled) {
      try {
        const result =
          await processAllQualifiedReferralRewards(
            auth.admin.id,
          );

        rewardProcessing = {
          status: "COMPLETED",
          result,
        };
      } catch (error) {
        console.error(
          "REFERRAL_REWARD_PROCESSING_ERROR",
          error,
        );

        rewardProcessing = {
          status: "FAILED",
          reason:
            "Settings were saved, but qualified referral rewards could not be processed. They can be retried later.",
        };
      }
    } else {
      rewardProcessing = {
        status: "NOT_RUN",
        reason: "The referral program is currently disabled.",
      };
    }

    return NextResponse.json({
      message: "Referral settings saved.",
      settings: serializeSettings(savedSettings),
      rewardProcessing,
    });
  } catch (error) {
    console.error("REFERRAL_SETTINGS_UPDATE_ERROR", error);

    return NextResponse.json(
      { error: "Unable to save referral settings." },
      { status: 500 },
    );
  }
}
