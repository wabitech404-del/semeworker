
import "server-only";

import {
  FinancialOperationType,
  LedgerEntrySide,
  Prisma,
  WalletStatus,
  WalletType,
  LedgerAccountType,
} from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

const WALLET_ACCOUNT_CODES: Record<WalletType, string> = {
  PLAY: "PLAYER_PLAY_WALLET",
  MAIN: "PLAYER_MAIN_WALLET",
};

type CounterAccountCode =
  | "CASH_CLEARING"
  | "TELEBIRR_CASH"
  | "CBE_CASH"
  | "PROMO_EXPENSE"
  | "REFERRAL_EXPENSE"
  | "PRIZE_EXPENSE"
  | "LEADERBOARD_REWARD_EXPENSE"
  | "CARD_SALES_REVENUE"
  | "REVENUE_PLATFORM_FEES";

type PostInput = {
  type: FinancialOperationType;
  idempotencyKey: string;
  description: string;
  reference?: string;
  walletId: string;
  direction: "CREDIT" | "DEBIT";
  amount: Prisma.Decimal;
  counterAccount: CounterAccountCode;
};

function isValidCounterAccountType(
  direction: PostInput["direction"],
  accountType: LedgerAccountType,
): boolean {
  if (direction === "CREDIT") {
    return (
      accountType === LedgerAccountType.ASSET ||
      accountType === LedgerAccountType.EXPENSE
    );
  }

  return (
    accountType === LedgerAccountType.ASSET ||
    accountType === LedgerAccountType.REVENUE
  );
}

export async function postWalletOperationInTransaction(
  tx: Tx,
  input: PostInput,
) {
  if (!input.amount.isFinite() || input.amount.lte(0)) {
    throw new Error("Amount must be greater than zero.");
  }

  if (input.amount.decimalPlaces() > 2) {
    throw new Error("ETB amounts cannot have more than two decimal places.");
  }

  const existing = await tx.financialOperation.findUnique({
    where: {
      idempotencyKey: input.idempotencyKey,
    },
  });

  if (existing) {
    throw new Error("This financial operation has already been processed.");
  }

  const wallet = await tx.wallet.findUnique({
    where: {
      id: input.walletId,
    },
  });

  if (!wallet || wallet.status !== WalletStatus.ACTIVE) {
    throw new Error("Active wallet not found.");
  }

  if (wallet.currency !== "ETB") {
    throw new Error("Only ETB wallets are supported.");
  }

  const available = wallet.balance.minus(wallet.reservedAmount);

  if (
    input.direction === "DEBIT" &&
    (
      available.lt(input.amount) ||
      wallet.balance.minus(input.amount).lt(wallet.reservedAmount)
    )
  ) {
    throw new Error("Insufficient available wallet balance.");
  }

  const walletAccountCode = WALLET_ACCOUNT_CODES[wallet.type];

  const accounts = await tx.ledgerAccount.findMany({
    where: {
      code: {
        in: [walletAccountCode, input.counterAccount],
      },
      currency: "ETB",
      isActive: true,
    },
  });

  const accountMap = new Map(
    accounts.map((account) => [account.code, account]),
  );

  const walletAccount = accountMap.get(walletAccountCode);
  const counterAccount = accountMap.get(input.counterAccount);

  if (!walletAccount || !counterAccount) {
    throw new Error("Required active ledger account is missing.");
  }

  if (walletAccount.type !== LedgerAccountType.LIABILITY) {
    throw new Error("Wallet ledger account must be a liability.");
  }

  if (
    !isValidCounterAccountType(input.direction, counterAccount.type)
  ) {
    throw new Error(
      "Counter ledger account type is incorrect for this wallet operation.",
    );
  }

  const walletSide =
    input.direction === "CREDIT"
      ? LedgerEntrySide.CREDIT
      : LedgerEntrySide.DEBIT;

  const counterSide =
    input.direction === "CREDIT"
      ? LedgerEntrySide.DEBIT
      : LedgerEntrySide.CREDIT;

  const operation = await tx.financialOperation.create({
    data: {
      type: input.type,
      idempotencyKey: input.idempotencyKey,
      description: input.description,
      reference: input.reference,
    },
  });

  const balanceAfter =
    input.direction === "CREDIT"
      ? wallet.balance.plus(input.amount)
      : wallet.balance.minus(input.amount);

  const updated = await tx.wallet.updateMany({
    where: {
      id: wallet.id,
      status: WalletStatus.ACTIVE,
      balance: wallet.balance,
      reservedAmount: wallet.reservedAmount,
    },
    data: {
      balance:
        input.direction === "CREDIT"
          ? {
              increment: input.amount,
            }
          : {
              decrement: input.amount,
            },
    },
  });

  if (updated.count !== 1) {
    throw new Error("Wallet changed during processing. Please retry.");
  }

  await tx.walletTransaction.create({
    data: {
      walletId: wallet.id,
      operationId: operation.id,
      type: input.type,
      amount: input.amount,
      balanceBefore: wallet.balance,
      balanceAfter,
      description: input.description,
      reference: input.reference,
    },
  });

  await tx.ledgerEntry.createMany({
    data: [
      {
        operationId: operation.id,
        accountId: walletAccount.id,
        side: walletSide,
        amount: input.amount,
        currency: "ETB",
        memo: input.description,
      },
      {
        operationId: operation.id,
        accountId: counterAccount.id,
        side: counterSide,
        amount: input.amount,
        currency: "ETB",
        memo: input.description,
      },
    ],
  });

  return operation;
}
