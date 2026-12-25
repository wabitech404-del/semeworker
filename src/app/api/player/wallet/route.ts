import "server-only";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentPlayer } from "@/lib/auth/sessions";
import { getMoneyAvailable } from "@/lib/finance/wallet-utils";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const player = await getCurrentPlayer();

    if (!player) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    const [wallets, deposits, withdrawals, paymentAccounts] =
      await Promise.all([
        prisma.wallet.findMany({
          where: { userId: player.id },
          select: {
            id: true,
            type: true,
            currency: true,
            balance: true,
            reservedAmount: true,
            status: true,
            updatedAt: true,
          },
        }),

        prisma.deposit.findMany({
          where: { userId: player.id },
          orderBy: { submittedAt: "desc" },
          take: 10,
          select: {
            id: true,
            method: true,
            amount: true,
            transactionRef: true,
            status: true,
            rejectionReason: true,
            submittedAt: true,
            reviewedAt: true,
          },
        }),

        prisma.withdrawal.findMany({
          where: { userId: player.id },
          orderBy: { requestedAt: "desc" },
          take: 10,
          select: {
            id: true,
            method: true,
            amount: true,
            destination: true,
            status: true,
            rejectionReason: true,
            requestedAt: true,
            completedAt: true,
          },
        }),

        prisma.paymentAccountConfig.findMany({
          where: { isEnabled: true },
          orderBy: { method: "asc" },
          select: {
            method: true,
            accountName: true,
            accountNumber: true,
            instructions: true,
            verificationMode: true,
          },
        }),
      ]);

    const playWallet = wallets.find((wallet) => wallet.type === "PLAY");
    const mainWallet = wallets.find((wallet) => wallet.type === "MAIN");

    if (!playWallet || !mainWallet) {
      return NextResponse.json(
        { error: "Your wallets are not properly initialized." },
        { status: 409 },
      );
    }

    const walletIds = wallets.map((wallet) => wallet.id);

    const transactions = await prisma.walletTransaction.findMany({
      where: {
        walletId: { in: walletIds },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        walletId: true,
        type: true,
        amount: true,
        balanceBefore: true,
        balanceAfter: true,
        description: true,
        reference: true,
        createdAt: true,
        wallet: {
          select: {
            type: true,
          },
        },
        operation: {
          select: {
            id: true,
            type: true,
            reference: true,
            description: true,
          },
        },
      },
    });

    const serializeWallet = (wallet: (typeof wallets)[number]) => ({
      id: wallet.id,
      type: wallet.type,
      currency: wallet.currency,
      balance: wallet.balance.toFixed(2),
      reservedAmount: wallet.reservedAmount.toFixed(2),
      availableBalance: getMoneyAvailable(
        wallet.balance,
        wallet.reservedAmount,
      ).toFixed(2),
      status: wallet.status,
      updatedAt: wallet.updatedAt,
    });

    return NextResponse.json({
      wallets: {
        play: serializeWallet(playWallet),
        main: serializeWallet(mainWallet),
      },

      totals: {
        combinedBalance: playWallet.balance
          .plus(mainWallet.balance)
          .toFixed(2),
        combinedAvailable: getMoneyAvailable(
          playWallet.balance,
          playWallet.reservedAmount,
        )
          .plus(
            getMoneyAvailable(
              mainWallet.balance,
              mainWallet.reservedAmount,
            ),
          )
          .toFixed(2),
      },

      transactions: transactions.map((transaction) => ({
        ...transaction,
        amount: transaction.amount.toFixed(2),
        balanceBefore: transaction.balanceBefore.toFixed(2),
        balanceAfter: transaction.balanceAfter.toFixed(2),
      })),

      deposits: deposits.map((deposit) => ({
        ...deposit,
        amount: deposit.amount.toFixed(2),
      })),

      withdrawals: withdrawals.map((withdrawal) => ({
        ...withdrawal,
        amount: withdrawal.amount.toFixed(2),
      })),

      paymentAccounts,
      serverTime: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Player wallet API error:", error);

    return NextResponse.json(
      { error: "Unable to load your wallet. Please try again." },
      { status: 500 },
    );
  }
}