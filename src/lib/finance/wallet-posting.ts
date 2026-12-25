import {
  FinancialOperationType,
  LedgerAccountType,
  LedgerEntrySide,
  Prisma,
  WalletStatus,
  WalletType,
} from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";

type WalletChange = {
  walletId: string;
  direction: "CREDIT" | "DEBIT";
  amount: Prisma.Decimal;
};

type CounterEntry = {
  accountCode: string;
  side: LedgerEntrySide;
  amount: Prisma.Decimal;
  memo?: string;
};

type PostWalletOperationInput = {
  type: FinancialOperationType;
  idempotencyKey: string;
  description: string;
  reference?: string;
  walletChanges: WalletChange[];
  counterEntries: CounterEntry[];
};

const WALLET_ACCOUNT_CODES: Record<WalletType, string> = {
  PLAY: "PLAYER_PLAY_WALLET",
  MAIN: "PLAYER_MAIN_WALLET",
};

const EXPECTED_ACCOUNT_TYPES: Record<string, LedgerAccountType> = {
  PLAYER_PLAY_WALLET: LedgerAccountType.LIABILITY,
  PLAYER_MAIN_WALLET: LedgerAccountType.LIABILITY,

  CASH_CLEARING: LedgerAccountType.ASSET,
  TELEBIRR_CASH: LedgerAccountType.ASSET,
  CBE_CASH: LedgerAccountType.ASSET,

  CARD_SALES_REVENUE: LedgerAccountType.REVENUE,

  PRIZE_EXPENSE: LedgerAccountType.EXPENSE,
  REFERRAL_EXPENSE: LedgerAccountType.EXPENSE,
  PROMO_EXPENSE: LedgerAccountType.EXPENSE,
  LEADERBOARD_REWARD_EXPENSE: LedgerAccountType.EXPENSE,
};

/**
 * Counter accounts permitted for each operation.
 *
 * The side is intentional:
 * - Deposits credit player wallet liabilities, so cash is debited.
 * - Withdrawals debit player wallet liabilities, so cash is credited.
 * - Card purchases credit card sales revenue.
 * - Prize/reward payouts debit their corresponding expense accounts.
 *
 * Unsupported operation types are rejected until their accounting
 * treatment is explicitly defined.
 */
const ALLOWED_COUNTER_ENTRIES: Partial<
  Record<
    FinancialOperationType,
    {
      accountCodes: string[];
      side: LedgerEntrySide;
    }
  >
> = {
  DEPOSIT: {
    accountCodes: ["CASH_CLEARING", "TELEBIRR_CASH", "CBE_CASH"],
    side: LedgerEntrySide.DEBIT,
  },

  WITHDRAWAL: {
    accountCodes: ["CASH_CLEARING", "TELEBIRR_CASH", "CBE_CASH"],
    side: LedgerEntrySide.CREDIT,
  },

  CARD_PURCHASE: {
    accountCodes: ["CARD_SALES_REVENUE"],
    side: LedgerEntrySide.CREDIT,
  },

  PRIZE_PAYOUT: {
    accountCodes: ["PRIZE_EXPENSE"],
    side: LedgerEntrySide.DEBIT,
  },

  REFERRAL_REWARD: {
    accountCodes: ["REFERRAL_EXPENSE"],
    side: LedgerEntrySide.DEBIT,
  },

  PROMO_REWARD: {
    accountCodes: ["PROMO_EXPENSE"],
    side: LedgerEntrySide.DEBIT,
  },

  WELCOME_BONUS: {
    accountCodes: ["PROMO_EXPENSE"],
    side: LedgerEntrySide.DEBIT,
  },

  LEADERBOARD_REWARD: {
    accountCodes: ["LEADERBOARD_REWARD_EXPENSE"],
    side: LedgerEntrySide.DEBIT,
  },
};

const ALLOWED_WALLET_DIRECTIONS: Partial<
  Record<FinancialOperationType, "CREDIT" | "DEBIT">
> = {
  DEPOSIT: "CREDIT",
  WITHDRAWAL: "DEBIT",
  CARD_PURCHASE: "DEBIT",
  PRIZE_PAYOUT: "CREDIT",
  REFERRAL_REWARD: "CREDIT",
  PROMO_REWARD: "CREDIT",
  WELCOME_BONUS: "CREDIT",
  LEADERBOARD_REWARD: "CREDIT",
};

function validateAmount(amount: Prisma.Decimal) {
  if (!amount.isFinite() || amount.lte(0)) {
    throw new Error("All amounts must be positive valid numbers.");
  }

  if (amount.decimalPlaces() > 2) {
    throw new Error("ETB amounts cannot have more than two decimal places.");
  }
}

function validateInput(input: PostWalletOperationInput) {
  if (
    !input.idempotencyKey.trim() ||
    input.idempotencyKey.length > 160
  ) {
    throw new Error("A valid idempotency key is required.");
  }

  if (
    !input.description.trim() ||
    input.description.length > 255
  ) {
    throw new Error("A valid operation description is required.");
  }

  if (
    input.reference !== undefined &&
    input.reference.length > 120
  ) {
    throw new Error("Operation reference is too long.");
  }

  if (!input.walletChanges.length) {
    throw new Error("At least one wallet change is required.");
  }

  if (!input.counterEntries.length) {
    throw new Error("At least one counter ledger entry is required.");
  }

  const walletIds = input.walletChanges.map((item) => item.walletId);

  if (walletIds.some((id) => !id.trim())) {
    throw new Error("Invalid wallet ID.");
  }

  if (new Set(walletIds).size !== walletIds.length) {
    throw new Error("A wallet can only appear once per operation.");
  }

  for (const change of input.walletChanges) {
    validateAmount(change.amount);

    if (change.direction !== "CREDIT" && change.direction !== "DEBIT") {
      throw new Error("Invalid wallet change direction.");
    }
  }

  for (const counter of input.counterEntries) {
    validateAmount(counter.amount);

    if (!counter.accountCode.trim()) {
      throw new Error("A counter ledger account is required.");
    }

    if (
      counter.side !== LedgerEntrySide.DEBIT &&
      counter.side !== LedgerEntrySide.CREDIT
    ) {
      throw new Error("Invalid ledger entry side.");
    }

    if (counter.memo && counter.memo.length > 255) {
      throw new Error("Ledger memo is too long.");
    }
  }
}

function validateCounterEntries(input: PostWalletOperationInput) {
  const rule = ALLOWED_COUNTER_ENTRIES[input.type];

  if (!rule) {
    throw new Error(
      `Counter-account rules are not configured for ${input.type}.`,
    );
  }

  const expectedWalletDirection =
    ALLOWED_WALLET_DIRECTIONS[input.type];

  if (!expectedWalletDirection) {
    throw new Error(
      `Wallet direction is not configured for ${input.type}.`,
    );
  }

  for (const change of input.walletChanges) {
    if (change.direction !== expectedWalletDirection) {
      throw new Error(
        `Invalid wallet direction for ${input.type}. Expected ${expectedWalletDirection}.`,
      );
    }
  }

  for (const counter of input.counterEntries) {
    if (!rule.accountCodes.includes(counter.accountCode)) {
      throw new Error(
        `Account ${counter.accountCode} is not permitted for ${input.type}.`,
      );
    }

    if (counter.side !== rule.side) {
      throw new Error(
        `Invalid counter-entry side for ${input.type}. Expected ${rule.side}.`,
      );
    }
  }
}

function assertBalanced(
  entries: {
    side: LedgerEntrySide;
    amount: Prisma.Decimal;
  }[],
) {
  const debits = entries
    .filter((entry) => entry.side === LedgerEntrySide.DEBIT)
    .reduce(
      (sum, entry) => sum.plus(entry.amount),
      new Prisma.Decimal(0),
    );

  const credits = entries
    .filter((entry) => entry.side === LedgerEntrySide.CREDIT)
    .reduce(
      (sum, entry) => sum.plus(entry.amount),
      new Prisma.Decimal(0),
    );

  if (!debits.equals(credits)) {
    throw new Error("Ledger entries are not balanced.");
  }
}

function makeEntryKey(entry: {
  accountCode: string;
  side: LedgerEntrySide;
  amount: Prisma.Decimal;
  currency: string;
  memo: string | null;
}) {
  return [
    entry.accountCode,
    entry.side,
    entry.amount.toFixed(2),
    entry.currency,
    entry.memo ?? "",
  ].join("|");
}

function assertSameOperation(
  existing: {
    type: FinancialOperationType;
    description: string | null;
    reference: string | null;
    walletTransactions: {
      walletId: string;
      amount: Prisma.Decimal;
      balanceBefore: Prisma.Decimal;
      balanceAfter: Prisma.Decimal;
    }[];
    ledgerEntries: {
      side: LedgerEntrySide;
      amount: Prisma.Decimal;
      currency: string;
      memo: string | null;
      account: {
        code: string;
        type: LedgerAccountType;
      };
    }[];
  },
  input: PostWalletOperationInput,
  wallets: {
    id: string;
    type: WalletType;
  }[],
) {
  for (const entry of existing.ledgerEntries) {
    const expectedType =
      EXPECTED_ACCOUNT_TYPES[entry.account.code];

    if (
      !expectedType ||
      entry.account.type !== expectedType
    ) {
      throw new Error(
        `Existing operation contains an invalid ledger account type: ${entry.account.code}.`,
      );
    }
  }

  if (
    existing.type !== input.type ||
    existing.description !== input.description ||
    existing.reference !== (input.reference ?? null)
  ) {
    throw new Error(
      "Idempotency key was already used for a different operation.",
    );
  }

  const expectedWalletTransactions = input.walletChanges
    .map((change) => ({
      walletId: change.walletId,
      amount: change.amount.toFixed(2),
      direction: change.direction,
    }))
    .sort((a, b) => a.walletId.localeCompare(b.walletId));

  const actualWalletTransactions = existing.walletTransactions
    .map((transaction) => {
      const difference = transaction.balanceAfter.minus(
        transaction.balanceBefore,
      );

      return {
        walletId: transaction.walletId,
        amount: transaction.amount.toFixed(2),
        direction: difference.gt(0)
          ? "CREDIT"
          : difference.lt(0)
            ? "DEBIT"
            : "INVALID",
      };
    })
    .sort((a, b) => a.walletId.localeCompare(b.walletId));

  if (
    JSON.stringify(expectedWalletTransactions) !==
    JSON.stringify(actualWalletTransactions)
  ) {
    throw new Error(
      "Idempotency key was already used with different wallet changes.",
    );
  }

  const walletById = new Map(
    wallets.map((wallet) => [wallet.id, wallet]),
  );

  const rawExpectedEntries = [
    ...input.walletChanges.map((change) => {
      const wallet = walletById.get(change.walletId);

      if (!wallet) {
        throw new Error("A wallet from the previous operation was not found.");
      }

      return {
        accountCode: WALLET_ACCOUNT_CODES[wallet.type],
        side:
          change.direction === "CREDIT"
            ? LedgerEntrySide.CREDIT
            : LedgerEntrySide.DEBIT,
        amount: change.amount,
        currency: "ETB",
        memo: input.description,
      };
    }),

    ...input.counterEntries.map((counter) => ({
      accountCode: counter.accountCode,
      side: counter.side,
      amount: counter.amount,
      currency: "ETB",
      memo: counter.memo ?? input.description,
    })),
  ];

  assertBalanced(rawExpectedEntries);

  const expectedEntries = rawExpectedEntries
    .map(makeEntryKey)
    .sort();

  const actualEntries = existing.ledgerEntries
    .map((entry) =>
      makeEntryKey({
        accountCode: entry.account.code,
        side: entry.side,
        amount: entry.amount,
        currency: entry.currency,
        memo: entry.memo,
      }),
    )
    .sort();

  if (JSON.stringify(expectedEntries) !== JSON.stringify(actualEntries)) {
    throw new Error(
      "Idempotency key was already used with different ledger entries.",
    );
  }
}

export async function postWalletOperation(
  input: PostWalletOperationInput,
) {
  validateInput(input);
  validateCounterEntries(input);

  const walletIds = input.walletChanges.map((item) => item.walletId);

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const result = await prisma.$transaction(
        async (tx) => {
          const existing = await tx.financialOperation.findUnique({
            where: { idempotencyKey: input.idempotencyKey },
            include: {
              walletTransactions: true,
              ledgerEntries: {
                include: {
                  account: true,
                },
              },
            },
          });

          const wallets = await tx.wallet.findMany({
            where: {
              id: {
                in: walletIds,
              },
            },
            select: {
              id: true,
              type: true,
              currency: true,
              balance: true,
              reservedAmount: true,
              status: true,
            },
          });

          if (wallets.length !== walletIds.length) {
            throw new Error("One or more wallets were not found.");
          }

          if (existing) {
            assertSameOperation(existing, input, wallets);

            return {
              operation: existing,
              alreadyProcessed: true,
            };
          }

          const walletById = new Map(
            wallets.map((wallet) => [wallet.id, wallet]),
          );

          const requiredAccountCodes = [
            ...new Set([
              ...wallets.map(
                (wallet) => WALLET_ACCOUNT_CODES[wallet.type],
              ),
              ...input.counterEntries.map(
                (counter) => counter.accountCode,
              ),
            ]),
          ];

          const accounts = await tx.ledgerAccount.findMany({
            where: {
              code: {
                in: requiredAccountCodes,
              },
              isActive: true,
              currency: "ETB",
            },
          });

          const accountByCode = new Map(
            accounts.map((account) => [account.code, account]),
          );

          for (const code of requiredAccountCodes) {
            const account = accountByCode.get(code);

            if (!account) {
              throw new Error(
                `Missing or inactive ledger account: ${code}`,
              );
            }

            const expectedType = EXPECTED_ACCOUNT_TYPES[code];

            if (!expectedType) {
              throw new Error(
                `Expected accounting type is not configured for account: ${code}`,
              );
            }

            if (account.type !== expectedType) {
              throw new Error(
                `Incorrect accounting type for ${code}. Expected ${expectedType}, received ${account.type}.`,
              );
            }
          }

          const ledgerLines: {
            accountId: string;
            side: LedgerEntrySide;
            amount: Prisma.Decimal;
            currency: string;
            memo: string | null;
          }[] = [];

          const transactionRows: {
            walletId: string;
            type: FinancialOperationType;
            amount: Prisma.Decimal;
            balanceBefore: Prisma.Decimal;
            balanceAfter: Prisma.Decimal;
            description: string;
            reference?: string;
          }[] = [];

          for (const change of input.walletChanges) {
            const wallet = walletById.get(change.walletId);

            if (!wallet) {
              throw new Error("Wallet not found.");
            }

            if (wallet.status !== WalletStatus.ACTIVE) {
              throw new Error("A wallet is not active.");
            }

            if (wallet.currency !== "ETB") {
              throw new Error("Only ETB wallets are supported.");
            }

            if (
              wallet.reservedAmount.lt(0) ||
              wallet.balance.lt(wallet.reservedAmount)
            ) {
              throw new Error("Wallet reserved balance is invalid.");
            }

            const available = wallet.balance.minus(
              wallet.reservedAmount,
            );

            if (
              change.direction === "DEBIT" &&
              available.lt(change.amount)
            ) {
              throw new Error("Insufficient available wallet balance.");
            }

            const balanceAfter =
              change.direction === "CREDIT"
                ? wallet.balance.plus(change.amount)
                : wallet.balance.minus(change.amount);

            if (balanceAfter.lt(wallet.reservedAmount)) {
              throw new Error(
                "Balance cannot fall below reserved funds.",
              );
            }

            const accountCode = WALLET_ACCOUNT_CODES[wallet.type];
            const account = accountByCode.get(accountCode);

            if (!account) {
              throw new Error(
                `Missing active ledger account: ${accountCode}`,
              );
            }

            ledgerLines.push({
              accountId: account.id,
              side:
                change.direction === "CREDIT"
                  ? LedgerEntrySide.CREDIT
                  : LedgerEntrySide.DEBIT,
              amount: change.amount,
              currency: wallet.currency,
              memo: input.description,
            });

            transactionRows.push({
              walletId: wallet.id,
              type: input.type,
              amount: change.amount,
              balanceBefore: wallet.balance,
              balanceAfter,
              description: input.description,
              reference: input.reference,
            });
          }

          for (const counter of input.counterEntries) {
            const account = accountByCode.get(counter.accountCode);

            if (!account) {
              throw new Error(
                `Missing active ledger account: ${counter.accountCode}`,
              );
            }

            ledgerLines.push({
              accountId: account.id,
              side: counter.side,
              amount: counter.amount,
              currency: account.currency,
              memo: counter.memo ?? input.description,
            });
          }

          assertBalanced(ledgerLines);

          const createdOperation = await tx.financialOperation.create({
            data: {
              type: input.type,
              idempotencyKey: input.idempotencyKey,
              description: input.description,
              reference: input.reference,
            },
          });

          for (const change of input.walletChanges) {
            const wallet = walletById.get(change.walletId);

            if (!wallet) {
              throw new Error("Wallet not found.");
            }

            const updated = await tx.wallet.updateMany({
              where: {
                id: wallet.id,
                status: WalletStatus.ACTIVE,
                balance: wallet.balance,
                reservedAmount: wallet.reservedAmount,
              },
              data: {
                balance:
                  change.direction === "CREDIT"
                    ? {
                        increment: change.amount,
                      }
                    : {
                        decrement: change.amount,
                      },
              },
            });

            if (updated.count !== 1) {
              throw new Error(
                "Wallet changed during processing. Retry.",
              );
            }
          }

          await tx.walletTransaction.createMany({
            data: transactionRows.map((row) => ({
              ...row,
              operationId: createdOperation.id,
            })),
          });

          await tx.ledgerEntry.createMany({
            data: ledgerLines.map((line) => ({
              ...line,
              operationId: createdOperation.id,
            })),
          });

          const operation =
            await tx.financialOperation.findUniqueOrThrow({
              where: {
                id: createdOperation.id,
              },
              include: {
                walletTransactions: true,
                ledgerEntries: true,
              },
            });

          return {
            operation,
            alreadyProcessed: false,
          };
        },
        {
          isolationLevel:
            Prisma.TransactionIsolationLevel.Serializable,
        },
      );

      return result;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2034" &&
        attempt < 2
      ) {
        continue;
      }

      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const duplicate =
          await prisma.financialOperation.findUnique({
            where: {
              idempotencyKey: input.idempotencyKey,
            },
            include: {
              walletTransactions: true,
              ledgerEntries: {
                include: {
                  account: true,
                },
              },
            },
          });

        if (duplicate) {
          const wallets = await prisma.wallet.findMany({
            where: {
              id: {
                in: walletIds,
              },
            },
            select: {
              id: true,
              type: true,
            },
          });

          assertSameOperation(duplicate, input, wallets);

          return {
            operation: duplicate,
            alreadyProcessed: true,
          };
        }
      }

      throw error;
    }
  }

  throw new Error(
    "Wallet operation failed after multiple retries.",
  );
}