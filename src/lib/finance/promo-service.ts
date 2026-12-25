
import "server-only";

import {
  Prisma,
  PromoRedemptionStatus,
  UserStatus,
} from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";

const MAX_SERIALIZATION_RETRIES = 3;

export class PromoRedemptionError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400,
  ) {
    super(message);
    this.name = "PromoRedemptionError";
  }
}

function isSerializationConflict(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2034"
  );
}

function normalizePromoCode(value: string): string {
  return value.trim().toUpperCase();
}

export async function redeemPromoCode(
  userId: string,
  rawCode: string,
) {
  const code = normalizePromoCode(rawCode);

  if (!code || code.length > 40 || !/^[A-Z0-9_-]{3,40}$/.test(code)) {
    throw new PromoRedemptionError("Please enter a valid promo code.");
  }

  for (
    let attempt = 1;
    attempt <= MAX_SERIALIZATION_RETRIES;
    attempt++
  ) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          const now = new Date();

          const user = await tx.user.findUnique({
            where: { id: userId },
            select: {
              id: true,
              status: true,
            },
          });

          if (!user || user.status !== UserStatus.ACTIVE) {
            throw new PromoRedemptionError(
              "Your account is not eligible to redeem promo codes.",
              403,
            );
          }

          const promo = await tx.promoCode.findUnique({
            where: { code },
          });

          if (!promo || !promo.isActive) {
            throw new PromoRedemptionError(
              "This promo code is invalid or inactive.",
            );
          }

          if (promo.startsAt && promo.startsAt > now) {
            throw new PromoRedemptionError(
              "This promo code is not available yet.",
            );
          }

          if (promo.expiresAt && promo.expiresAt <= now) {
            throw new PromoRedemptionError(
              "This promo code has expired.",
            );
          }

          const previousRedemptions =
            await tx.promoRedemption.count({
              where: {
                userId,
                promoCodeId: promo.id,
                status: {
                  not: PromoRedemptionStatus.REJECTED,
                },
              },
            });

          if (previousRedemptions >= promo.perUserLimit) {
            throw new PromoRedemptionError(
              "You have already reached the redemption limit for this promo code.",
              409,
            );
          }

          if (
            promo.maxRedemptions !== null &&
            promo.redeemedCount >= promo.maxRedemptions
          ) {
            throw new PromoRedemptionError(
              "This promo code has reached its redemption limit.",
              409,
            );
          }

          // Atomically reserve one global redemption slot.
          // The redeemedCount condition prevents two requests from
          // consuming the same available slot.
          const reservation = await tx.promoCode.updateMany({
            where: {
              id: promo.id,
              isActive: true,
              redeemedCount: promo.redeemedCount,
              startsAt: promo.startsAt,
              expiresAt: promo.expiresAt,
              OR: [
                { maxRedemptions: null },
                {
                  maxRedemptions: {
                    gt: promo.redeemedCount,
                  },
                },
              ],
            },
            data: {
              redeemedCount: {
                increment: 1,
              },
            },
          });

          if (reservation.count !== 1) {
            throw new PromoRedemptionError(
              "This promo code is no longer available. Please try again.",
              409,
            );
          }

          const redemption = await tx.promoRedemption.create({
            data: {
              promoCodeId: promo.id,
              userId,
              status: PromoRedemptionStatus.PENDING,
            },
            select: {
              id: true,
              status: true,
              redeemedAt: true,
            },
          });

          return {
            success: true,
            message:
              "Promo code accepted. Complete its qualifying action to receive your reward.",
            redemption: {
              id: redemption.id,
              code: promo.code,
              status: redemption.status,
              redeemedAt: redemption.redeemedAt,
              rewardType: promo.rewardType,
              rewardBasis: promo.rewardBasis,
              walletType: promo.walletType,
              rewardValue: promo.rewardValue.toString(),
              minQualifyingAmount:
                promo.minQualifyingAmount?.toString() ?? null,
            },
          };
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          maxWait: 5000,
          timeout: 10000,
        },
      );
    } catch (error) {
      if (
        isSerializationConflict(error) &&
        attempt < MAX_SERIALIZATION_RETRIES
      ) {
        continue;
      }

      throw error;
    }
  }

  throw new PromoRedemptionError(
    "Unable to redeem this promo code. Please try again.",
    409,
  );
}
