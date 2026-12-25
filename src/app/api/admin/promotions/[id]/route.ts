
import "server-only";

import { NextRequest, NextResponse } from "next/server";
import {
  Prisma,
  PromoRedemptionStatus,
  PromoRewardBasis,
  PromoRewardType,
  RewardWalletType,
} from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/admin";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type JsonRecord = Record<string, unknown>;



function isRecord(value: unknown): value is JsonRecord {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function hasOwn(object: JsonRecord, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function parsePositiveInteger(
  value: unknown,
  field: string,
  nullable = false,
): number | null {
  if (nullable && value === null) {
    return null;
  }

  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value <= 0
  ) {
    throw new Error(`${field} must be a positive integer.`);
  }

  return value;
}

function parseDecimal(
  value: unknown,
  field: string,
  nullable = false,
): Prisma.Decimal | null {
  if (nullable && value === null) {
    return null;
  }

  if (
    typeof value !== "string" &&
    typeof value !== "number"
  ) {
    throw new Error(`${field} must be a valid decimal amount.`);
  }

  const normalized = String(value).trim();

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    throw new Error(
      `${field} must be positive and have no more than 2 decimal places.`,
    );
  }

  const amount = new Prisma.Decimal(normalized);

  if (!amount.isFinite() || amount.lte(0)) {
    throw new Error(`${field} must be greater than zero.`);
  }

  return amount;
}

function parseOptionalDate(
  value: unknown,
  field: string,
): Date | null {
  if (value === null) {
    return null;
  }

  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${field} must be a valid date or null.`);
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new Error(`${field} must be a valid date.`);
  }

  return date;
}

function parseEnum<T extends string>(
  value: unknown,
  values: readonly T[],
  field: string,
): T {
  if (
    typeof value !== "string" ||
    !values.includes(value as T)
  ) {
    throw new Error(`${field} has an invalid value.`);
  }

  return value as T;
}

function parsePatch(body: JsonRecord): Prisma.PromoCodeUpdateInput {
  const data: Prisma.PromoCodeUpdateInput = {};

  if (hasOwn(body, "code")) {
    if (typeof body.code !== "string") {
      throw new Error("Code must be a string.");
    }

    const code = body.code.trim().toUpperCase();

    if (!/^[A-Z0-9_-]{3,40}$/.test(code)) {
      throw new Error(
        "Code must contain 3–40 characters using letters, numbers, underscores, or hyphens.",
      );
    }

    data.code = code;
  }

  if (hasOwn(body, "rewardType")) {
    data.rewardType = parseEnum(
      body.rewardType,
      Object.values(PromoRewardType),
      "Reward type",
    );
  }

  if (hasOwn(body, "rewardValue")) {
    data.rewardValue = parseDecimal(
      body.rewardValue,
      "Reward value",
    )!;
  }

  if (hasOwn(body, "walletType")) {
    data.walletType = parseEnum(
      body.walletType,
      Object.values(RewardWalletType),
      "Wallet type",
    );
  }

  if (hasOwn(body, "rewardBasis")) {
    data.rewardBasis = parseEnum(
      body.rewardBasis,
      Object.values(PromoRewardBasis),
      "Reward basis",
    );
  }

  if (hasOwn(body, "maxRedemptions")) {
    data.maxRedemptions = parsePositiveInteger(
      body.maxRedemptions,
      "Maximum redemptions",
      true,
    );
  }

  if (hasOwn(body, "perUserLimit")) {
    data.perUserLimit = parsePositiveInteger(
      body.perUserLimit,
      "Per-user limit",
    )!;
  }

  if (hasOwn(body, "minQualifyingAmount")) {
    data.minQualifyingAmount = parseDecimal(
      body.minQualifyingAmount,
      "Minimum qualifying amount",
      true,
    );
  }

  if (hasOwn(body, "startsAt")) {
    data.startsAt = parseOptionalDate(
      body.startsAt,
      "Start date",
    );
  }

  if (hasOwn(body, "expiresAt")) {
    data.expiresAt = parseOptionalDate(
      body.expiresAt,
      "Expiry date",
    );
  }

  if (hasOwn(body, "isActive")) {
    if (typeof body.isActive !== "boolean") {
      throw new Error("isActive must be a boolean.");
    }

    data.isActive = body.isActive;
  }

  return data;
}

function decimalChanged(
  before: Prisma.Decimal | null,
  after: Prisma.Decimal | null,
): boolean {
  if (before === null || after === null) {
    return before !== after;
  }

  return !before.equals(after);
}



function snapshot(promo: {
  id: string;
  code: string;
  rewardType: PromoRewardType;
  rewardValue: Prisma.Decimal;
  walletType: RewardWalletType;
  maxRedemptions: number | null;
  perUserLimit: number;
  redeemedCount: number;
  startsAt: Date | null;
  expiresAt: Date | null;
  isActive: boolean;
  rewardBasis: PromoRewardBasis;
  minQualifyingAmount: Prisma.Decimal | null;
}) {
  return {
    id: promo.id,
    code: promo.code,
    rewardType: promo.rewardType,
    rewardValue: promo.rewardValue.toString(),
    walletType: promo.walletType,
    maxRedemptions: promo.maxRedemptions,
    perUserLimit: promo.perUserLimit,
    redeemedCount: promo.redeemedCount,
    startsAt: promo.startsAt?.toISOString() ?? null,
    expiresAt: promo.expiresAt?.toISOString() ?? null,
    isActive: promo.isActive,
    rewardBasis: promo.rewardBasis,
    minQualifyingAmount:
      promo.minQualifyingAmount?.toString() ?? null,
  };
}

export async function GET(
  _request: NextRequest,
  context: RouteContext,
) {
  try {
    const auth = await requireAdmin(["OWNER"]);

    if (!auth.ok) {
      return auth.response;
    }

    const { id } = await context.params;

    const promoCode = await prisma.promoCode.findUnique({
      where: { id },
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
          take: 50,
          include: {
            user: {
              select: {
                id: true,
              },
            },
          },
        },
      },
    });

    if (!promoCode) {
      return NextResponse.json(
        { error: "Promo code not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      promoCode,
    });
  } catch (error) {
    console.error("GET admin promo code error:", error);

    return NextResponse.json(
      { error: "Unable to retrieve promo code." },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: RouteContext,
) {
  try {
    const auth = await requireAdmin(["OWNER"]);

    if (!auth.ok) {
      return auth.response;
    }

    const { id } = await context.params;

    const body: unknown = await request.json();

    if (!isRecord(body) || Object.keys(body).length === 0) {
      return NextResponse.json(
        { error: "A non-empty update object is required." },
        { status: 400 },
      );
    }

    const data = parsePatch(body);

    const result = await prisma.$transaction(
      async (tx) => {
        const existing = await tx.promoCode.findUnique({
          where: { id },
        });

        if (!existing) {
          throw new Error("PROMO_NOT_FOUND");
        }

        const mergedStartsAt = hasOwn(body, "startsAt")
          ? (data.startsAt as Date | null)
          : existing.startsAt;

        const mergedExpiresAt = hasOwn(body, "expiresAt")
          ? (data.expiresAt as Date | null)
          : existing.expiresAt;

        if (
          mergedStartsAt &&
          mergedExpiresAt &&
          mergedExpiresAt <= mergedStartsAt
        ) {
          throw new Error(
            "Expiry date must be later than the start date.",
          );
        }

        const mergedRewardType =
          (data.rewardType as PromoRewardType | undefined) ??
          existing.rewardType;

        const mergedRewardValue =
          (data.rewardValue as Prisma.Decimal | undefined) ??
          existing.rewardValue;

        if (
          mergedRewardType === PromoRewardType.PERCENTAGE &&
          mergedRewardValue.gt(100)
        ) {
          throw new Error(
            "Percentage reward cannot exceed 100.",
          );
        }

        const hasRedemptions = await tx.promoRedemption.count({
          where: { promoCodeId: id },
        });

        const rewardRulesChanged =
          (hasOwn(body, "rewardType") &&
            data.rewardType !== existing.rewardType) ||
          (hasOwn(body, "rewardValue") &&
            decimalChanged(
              existing.rewardValue,
              data.rewardValue as Prisma.Decimal,
            )) ||
          (hasOwn(body, "walletType") &&
            data.walletType !== existing.walletType) ||
          (hasOwn(body, "rewardBasis") &&
            data.rewardBasis !== existing.rewardBasis) ||
          (hasOwn(body, "minQualifyingAmount") &&
            decimalChanged(
              existing.minQualifyingAmount,
              data.minQualifyingAmount as Prisma.Decimal | null,
            ));

        if (hasRedemptions > 0 && rewardRulesChanged) {
          throw new Error(
            "REWARD_RULES_LOCKED: Reward settings cannot be changed after redemption records exist.",
          );
        }

        const nextMaxRedemptions = hasOwn(body, "maxRedemptions")
          ? (data.maxRedemptions as number | null)
          : existing.maxRedemptions;

        if (
          nextMaxRedemptions !== null &&
          nextMaxRedemptions < existing.redeemedCount
        ) {
          throw new Error(
            `Maximum redemptions cannot be lower than the current redeemed count (${existing.redeemedCount}).`,
          );
        }

        const nextPerUserLimit = hasOwn(body, "perUserLimit")
          ? (data.perUserLimit as number)
          : existing.perUserLimit;

        if (nextPerUserLimit < existing.perUserLimit) {
          const userRedemptionCounts =
            await tx.promoRedemption.groupBy({
              by: ["userId"],
              where: {
                promoCodeId: id,
                status: {
                  not: PromoRedemptionStatus.REJECTED,
                },
              },
              _count: {
                _all: true,
              },
            });

          const highestUserCount = Math.max(
            0,
            ...userRedemptionCounts.map(
              (item) => item._count._all,
            ),
          );

          if (nextPerUserLimit < highestUserCount) {
            throw new Error(
              `Per-user limit cannot be lower than an existing user's redemption count (${highestUserCount}).`,
            );
          }
        }

        const updated = await tx.promoCode.update({
          where: { id },
          data,
        });

        await tx.auditLog.create({
          data: {
            adminId: auth.admin.id,
            action: "PROMO_CODE_UPDATED",
            entityType: "PROMO_CODE",
            entityId: id,
            severity: "INFO",
            details: {
              before: snapshot(existing),
              after: snapshot(updated),
            },
          },
        });

        return updated;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );

    return NextResponse.json({
      message: "Promo code updated successfully.",
      promoCode: result,
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 },
      );
    }

    if (error instanceof Error) {
      if (error.message === "PROMO_NOT_FOUND") {
        return NextResponse.json(
          { error: "Promo code not found." },
          { status: 404 },
        );
      }

      if (error.message.startsWith("REWARD_RULES_LOCKED:")) {
        return NextResponse.json(
          { error: error.message.replace("REWARD_RULES_LOCKED: ", "") },
          { status: 409 },
        );
      }

      if (
        error.message.includes("must") ||
        error.message.includes("cannot") ||
        error.message.includes("cannot exceed") ||
        error.message.includes("later than")
      ) {
        return NextResponse.json(
          { error: error.message },
          { status: 400 },
        );
      }
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "A promo code with this code already exists." },
        { status: 409 },
      );
    }

    console.error("PATCH admin promo code error:", error);

    return NextResponse.json(
      { error: "Unable to update promo code." },
      { status: 500 },
    );
  }
}
