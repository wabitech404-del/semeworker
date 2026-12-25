
import "server-only";

import { NextResponse } from "next/server";
import {
  Prisma,
  PromoRewardBasis,
  PromoRewardType,
  RewardWalletType,
} from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/admin";

type PromoInput = {
  code: string;
  rewardType: PromoRewardType;
  rewardValue: Prisma.Decimal;
  walletType: RewardWalletType;
  rewardBasis: PromoRewardBasis;
  maxRedemptions: number | null;
  perUserLimit: number;
  minQualifyingAmount: Prisma.Decimal | null;
  startsAt: Date | null;
  expiresAt: Date | null;
  isActive: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePositiveInteger(
  value: unknown,
  field: string,
): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value <= 0
  ) {
    throw new Error(`${field} must be a positive whole number.`);
  }

  return value;
}

function parseOptionalDate(
  value: unknown,
  field: string,
): Date | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  if (typeof value !== "string") {
    throw new Error(`${field} must be a valid date.`);
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new Error(`${field} must be a valid date.`);
  }

  return date;
}

function parsePromoInput(body: unknown): PromoInput {
  if (!isRecord(body)) {
    throw new Error("Invalid request body.");
  }

  const code =
    typeof body.code === "string"
      ? body.code.trim().toUpperCase()
      : "";

  if (!/^[A-Z0-9_-]{3,40}$/.test(code)) {
    throw new Error(
      "Promo code must contain 3–40 letters, numbers, underscores, or hyphens.",
    );
  }

  if (
    typeof body.rewardType !== "string" ||
    !Object.values(PromoRewardType).includes(
      body.rewardType as PromoRewardType,
    )
  ) {
    throw new Error("Invalid promo reward type.");
  }

  if (
    typeof body.walletType !== "string" ||
    !Object.values(RewardWalletType).includes(
      body.walletType as RewardWalletType,
    )
  ) {
    throw new Error("Invalid reward wallet.");
  }

  if (
    typeof body.rewardBasis !== "string" ||
    !Object.values(PromoRewardBasis).includes(
      body.rewardBasis as PromoRewardBasis,
    )
  ) {
    throw new Error("Invalid promo reward basis.");
  }

  if (
    typeof body.rewardValue !== "string" &&
    typeof body.rewardValue !== "number"
  ) {
    throw new Error("Enter a valid reward value.");
  }

  const rewardValueText = String(body.rewardValue).trim();

  if (!/^\d+(\.\d{1,2})?$/.test(rewardValueText)) {
    throw new Error(
      "Reward value must be positive and have at most two decimal places.",
    );
  }

  const rewardValue = new Prisma.Decimal(rewardValueText);

  if (!rewardValue.isFinite() || rewardValue.lte(0)) {
    throw new Error("Reward value must be greater than zero.");
  }

  if (
    body.rewardType === PromoRewardType.PERCENTAGE &&
    rewardValue.gt(100)
  ) {
    throw new Error("Percentage rewards cannot exceed 100%.");
  }

  const maxRedemptions =
    body.maxRedemptions === undefined ||
    body.maxRedemptions === null ||
    body.maxRedemptions === ""
      ? null
      : parsePositiveInteger(
          body.maxRedemptions,
          "Maximum redemptions",
        );

  const perUserLimit =
    body.perUserLimit === undefined
      ? 1
      : parsePositiveInteger(body.perUserLimit, "Per-user limit");

  if (perUserLimit > 100000) {
    throw new Error("Per-user limit is too large.");
  }

  let minQualifyingAmount: Prisma.Decimal | null = null;

  if (
    body.minQualifyingAmount !== undefined &&
    body.minQualifyingAmount !== null &&
    body.minQualifyingAmount !== ""
  ) {
    if (
      typeof body.minQualifyingAmount !== "string" &&
      typeof body.minQualifyingAmount !== "number"
    ) {
      throw new Error("Invalid minimum qualifying amount.");
    }

    const value = String(body.minQualifyingAmount).trim();

    if (!/^\d+(\.\d{1,2})?$/.test(value)) {
      throw new Error(
        "Minimum qualifying amount must have at most two decimal places.",
      );
    }

    minQualifyingAmount = new Prisma.Decimal(value);

    if (!minQualifyingAmount.isFinite() || minQualifyingAmount.lte(0)) {
      throw new Error(
        "Minimum qualifying amount must be greater than zero.",
      );
    }
  }

  const startsAt = parseOptionalDate(body.startsAt, "Start date");
  const expiresAt = parseOptionalDate(body.expiresAt, "Expiry date");

  if (startsAt && expiresAt && expiresAt <= startsAt) {
    throw new Error("Expiry date must be later than the start date.");
  }

  const isActive =
    body.isActive === undefined ? true : body.isActive;

  if (typeof isActive !== "boolean") {
    throw new Error("Invalid active status.");
  }

  return {
    code,
    rewardType: body.rewardType as PromoRewardType,
    rewardValue,
    walletType: body.walletType as RewardWalletType,
    rewardBasis: body.rewardBasis as PromoRewardBasis,
    maxRedemptions,
    perUserLimit,
    minQualifyingAmount,
    startsAt,
    expiresAt,
    isActive,
  };
}

export async function GET() {
  const auth = await requireAdmin(["OWNER"]);

  if (!auth.ok) {
    return auth.response;
  }

  try {
    const promoCodes = await prisma.promoCode.findMany({
      orderBy: {
        createdAt: "desc",
      },
      include: {
        _count: {
          select: {
            redemptions: true,
          },
        },
        redemptions: {
          orderBy: {
            redeemedAt: "desc",
          },
          take: 10,
          include: {
            user: {
              select: {
                id: true,
                telegramUsername: true,
                firstName: true,
                lastName: true,
              },
            },
          },
        },
      },
    });

    return NextResponse.json({
      promoCodes,
      total: promoCodes.length,
    });
  } catch (error) {
    console.error("Admin promo list error:", error);

    return NextResponse.json(
      { error: "Unable to load promo codes." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin(["OWNER"]);

  if (!auth.ok) {
    return auth.response;
  }

  try {
    const body: unknown = await request.json();
    const input = parsePromoInput(body);

    const promoCode = await prisma.$transaction(
      async (tx) => {
        const created = await tx.promoCode.create({
          data: input,
        });

        await tx.auditLog.create({
          data: {
            adminId: auth.admin.id,
            action: "PROMO_CODE_CREATED",
            entityType: "PROMO_CODE",
            entityId: created.id,
            details: {
              code: created.code,
              rewardType: created.rewardType,
              rewardValue: created.rewardValue.toFixed(2),
              walletType: created.walletType,
              rewardBasis: created.rewardBasis,
              maxRedemptions: created.maxRedemptions,
              perUserLimit: created.perUserLimit,
              minQualifyingAmount:
                created.minQualifyingAmount?.toFixed(2) ?? null,
              startsAt: created.startsAt?.toISOString() ?? null,
              expiresAt: created.expiresAt?.toISOString() ?? null,
              isActive: created.isActive,
            },
          },
        });

        return created;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );

    return NextResponse.json(
      {
        message: "Promo code created successfully.",
        promoCode,
      },
      { status: 201 },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "This promo code already exists." },
        { status: 409 },
      );
    }

    if (error instanceof Error) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 },
      );
    }

    console.error("Admin promo creation error:", error);

    return NextResponse.json(
      { error: "Unable to create promo code." },
      { status: 500 },
    );
  }
}
