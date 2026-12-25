import { Prisma, WalletType } from "@/generated/prisma/client";

import { getMoneyAvailable } from "./wallet-utils";

export async function getPlayerWallets(
  tx: Prisma.TransactionClient,
  userId: string,
) {
  const wallets = await tx.wallet.findMany({
    where: {
      userId,
      type: {
        in: [WalletType.PLAY, WalletType.MAIN],
      },
    },
  });

  const playWallet = wallets.find(
    (wallet) => wallet.type === WalletType.PLAY,
  );

  const mainWallet = wallets.find(
    (wallet) => wallet.type === WalletType.MAIN,
  );

  if (!playWallet || !mainWallet) {
    throw new Error("Player wallets are not properly initialized.");
  }

  return { playWallet, mainWallet };
}

export async function calculateWalletDebit(
  wallets: Awaited<ReturnType<typeof getPlayerWallets>>,
  amount: Prisma.Decimal,
) {
  if (amount.lte(0)) {
    throw new Error("Amount must be greater than zero.");
  }

  const { playWallet, mainWallet } = wallets;

  if (
    playWallet.status !== "ACTIVE" ||
    mainWallet.status !== "ACTIVE"
  ) {
    throw new Error("One or more player wallets are not active.");
  }

  const playAvailable = getMoneyAvailable(
    playWallet.balance,
    playWallet.reservedAmount,
  );

  const mainAvailable = getMoneyAvailable(
    mainWallet.balance,
    mainWallet.reservedAmount,
  );

  const totalAvailable = playAvailable.plus(mainAvailable);

  if (totalAvailable.lt(amount)) {
    throw new Error("Insufficient wallet balance.");
  }

  const playDebit = Prisma.Decimal.min(playAvailable, amount);
  const mainDebit = amount.minus(playDebit);

  return [
    ...(playDebit.gt(0)
      ? [{
          walletId: playWallet.id,
          type: WalletType.PLAY,
          amount: playDebit,
        }]
      : []),
    ...(mainDebit.gt(0)
      ? [{
          walletId: mainWallet.id,
          type: WalletType.MAIN,
          amount: mainDebit,
        }]
      : []),
  ];
}