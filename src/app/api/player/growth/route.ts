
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

    const [user, referrals, referralRewardSummary, promoRedemptions] =
      await Promise.all([
        prisma.user.findUnique({
          where: { id: player.id },
          select: {
            referralCode: true,
          },
        }),

        prisma.referral.findMany({
          where: {
            referrerId: player.id,
          },
          orderBy: {
            createdAt: "desc",
          },
          select: {
            id: true,
            status: true,
            createdAt: true,
            qualifiedAt: true,
            rewardedAt: true,
            referredUser: {
              select: {
                firstName: true,
                lastName: true,
              },
            },
            rewards: {
              select: {
                beneficiaryType: true,
                amount: true,
                walletType: true,
                financialOperationId: true,
              },
            },
          },
        }),

        prisma.referralReward.aggregate({
          where: {
            beneficiaryUserId: player.id,
          },
          _sum: {
            amount: true,
          },
          _count: {
            _all: true,
          },
        }),

        prisma.promoRedemption.findMany({
          where: {
            userId: player.id,
          },
          orderBy: {
            redeemedAt: "desc",
          },
          take: 30,
          select: {
            id: true,
            status: true,
            redeemedAt: true,
            rewardAmount: true,
            walletType: true,
            qualifyingOperationId: true,
            promoCode: {
              select: {
                code: true,
                rewardType: true,
                rewardBasis: true,
              },
            },
          },
        }),
      ]);

    const referralStats = {
      totalInvited: referrals.length,
      pending: referrals.filter(
        (referral) => referral.status === "PENDING",
      ).length,
      qualified: referrals.filter(
        (referral) =>
          referral.status === "QUALIFIED" ||
          referral.status === "REWARDED",
      ).length,
      rewarded: referrals.filter(
        (referral) => referral.status === "REWARDED",
      ).length,
    };

    return NextResponse.json({
      referral: {
        code: user?.referralCode ?? null,
        stats: referralStats,
        totalRewardsEarned: (
          referralRewardSummary._sum.amount ?? 0
        ).toString(),
        referrals: referrals.map((referral) => ({
          id: referral.id,
          status: referral.status,
          createdAt: referral.createdAt,
          qualifiedAt: referral.qualifiedAt,
          rewardedAt: referral.rewardedAt,
          referredPlayer: {
            firstName: referral.referredUser.firstName,
            lastName: referral.referredUser.lastName,
          },
          rewards: referral.rewards.map((reward) => ({
            beneficiaryType: reward.beneficiaryType,
            amount: reward.amount.toString(),
            walletType: reward.walletType,
            financialOperationId: reward.financialOperationId,
          })),
        })),
      },

      promoRedemptions: promoRedemptions.map((redemption) => ({
        id: redemption.id,
        code: redemption.promoCode.code,
        status: redemption.status,
        redeemedAt: redemption.redeemedAt,
        rewardAmount: redemption.rewardAmount?.toString() ?? null,
        walletType: redemption.walletType,
        rewardBasis: redemption.promoCode.rewardBasis,
        qualifyingOperationId: redemption.qualifyingOperationId,
      })),

      promoStats: {
        totalRedemptions: promoRedemptions.length,
        rewarded: promoRedemptions.filter(
          (redemption) => redemption.status === "REWARDED",
        ).length,
        pending: promoRedemptions.filter(
          (redemption) => redemption.status === "PENDING",
        ).length,
      },
    });
  } catch (error) {
    console.error("Player growth GET error:", error);

    return NextResponse.json(
      { error: "Unable to load your rewards and referrals." },
      { status: 500 },
    );
  }
}
