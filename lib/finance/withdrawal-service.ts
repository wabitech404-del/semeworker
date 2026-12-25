import "server-only";

import {
  AuditSeverity,
  FinancialOperationType,
  LedgerAccountType,
  LedgerEntrySide,
  PaymentMethod,
  Prisma,
  WalletStatus,
  WalletType,
  WithdrawalStatus,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit/audit-log";

const MIN_WITHDRAWAL_ETB = process.env.MIN_WITHDRAWAL_ETB ?? "50";

function parseAmount(value: string | number | Prisma.Decimal) {
  let amount: Prisma.Decimal;

  try {
    amount = new Prisma.Decimal(value);
  } catch {
    throw new Error("Enter a valid withdrawal amount.");
  }

  if (!amount.isFinite() || amount.lte(0)) {
    throw new Error("Withdrawal amount must be greater than zero.");
  }

  if (amount.decimalPlaces() > 2) {
    throw new Error("ETB amounts cannot have more than two decimal places.");
  }

  if (amount.lt(MIN_WITHDRAWAL_ETB)) {
    throw new Error(`Minimum withdrawal is ${MIN_WITHDRAWAL_ETB} ETB.`);
  }

  return amount;
}

function validateMethod(method: PaymentMethod) {
  if (
    method !== PaymentMethod.TELEBIRR &&
    method !== PaymentMethod.CBE
  ) {
    throw new Error("Unsupported withdrawal method.");
  }
}

function cashAccountCode(method: PaymentMethod) {
  return method === PaymentMethod.TELEBIRR
    ? "TELEBIRR_CASH"
    : "CBE_CASH";
}



/**
 * Player requests a withdrawal.
 * This reserves MAIN wallet funds without reducing the wallet balance.
 */
export async function createWithdrawalRequest(input: {
  userId: string;
  method: PaymentMethod;
  amount: string | number;
  destination: string;
}) {
  validateMethod(input.method);

  const amount = parseAmount(input.amount);
  const destination = input.destination.trim();

  if (!destination || destination.length > 160) {
    throw new Error("Enter a valid withdrawal destination.");
  }

  return prisma.$transaction(
    async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: input.userId },
        select: { id: true, status: true },
      });

      if (!user || user.status !== "ACTIVE") {
        throw new Error(
          "Your account is not eligible to request withdrawals.",
        );
      }

      const wallet = await tx.wallet.findUnique({
        where: {
          userId_type: {
            userId: input.userId,
            type: WalletType.MAIN,
          },
        },
      });

      if (!wallet || wallet.status !== WalletStatus.ACTIVE) {
        throw new Error("Your MAIN wallet is not available.");
      }

      if (wallet.currency !== "ETB") {
        throw new Error("Unsupported wallet currency.");
      }

      const available = wallet.balance.minus(wallet.reservedAmount);

      if (available.lt(amount)) {
        throw new Error("Insufficient available MAIN wallet balance.");
      }

      // Optimistic conditional update prevents two simultaneous requests
      // from reserving the same available funds.
      const reservation = await tx.wallet.updateMany({
        where: {
          id: wallet.id,
          status: WalletStatus.ACTIVE,
          balance: wallet.balance,
          reservedAmount: wallet.reservedAmount,
        },
        data: {
          reservedAmount: {
            increment: amount,
          },
        },
      });

      if (reservation.count !== 1) {
        throw new Error("Wallet changed. Please try again.");
      }

      const withdrawal = await tx.withdrawal.create({
        data: {
          userId: input.userId,
          method: input.method,
          amount,
          destination,
          status: WithdrawalStatus.PENDING,
        },
        select: {
          id: true,
          method: true,
          amount: true,
          destination: true,
          status: true,
          requestedAt: true,
        },
      });
      await writeAuditLog(
  {
    action: "WITHDRAWAL_REQUESTED",
    entityType: "WITHDRAWAL",
    entityId: withdrawal.id,
    details: {
      amount: amount.toFixed(2),
      method: input.method,
      walletType: WalletType.MAIN,
      fundsReserved: true,
    },
  },
  tx,
);

      return withdrawal;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
}

/**
 * Player can only view their own withdrawal records.
 */
export async function getPlayerWithdrawals(userId: string) {
  return prisma.withdrawal.findMany({
    where: { userId },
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
    orderBy: {
      requestedAt: "desc",
    },
    take: 100,
  });
}

/**
 * Finance Admin confirms that the external payment was actually sent.
 *
 * The amount is deducted from both balance and reservedAmount.
 * The wallet liability is debited and the cash asset is credited.
 */
export async function markWithdrawalPaid(input: {
  withdrawalId: string;
  adminId: string;
}) {
  return prisma.$transaction(
    async (tx) => {
      const withdrawal = await tx.withdrawal.findUnique({
        where: { id: input.withdrawalId },
      });

      if (!withdrawal) {
        throw new Error("Withdrawal not found.");
      }

      if (
        withdrawal.status !== WithdrawalStatus.PENDING &&
        withdrawal.status !== WithdrawalStatus.PROCESSING
      ) {
        throw new Error("This withdrawal has already been reviewed.");
      }

      if (withdrawal.financialOperationId) {
        throw new Error("This withdrawal already has a financial operation.");
      }

      const wallet = await tx.wallet.findUnique({
        where: {
          userId_type: {
            userId: withdrawal.userId,
            type: WalletType.MAIN,
          },
        },
      });

      if (!wallet || wallet.status !== WalletStatus.ACTIVE) {
        throw new Error("The player's MAIN wallet is unavailable.");
      }

      if (
        wallet.balance.lt(withdrawal.amount) ||
        wallet.reservedAmount.lt(withdrawal.amount)
      ) {
        throw new Error("Wallet reservation is inconsistent. Do not pay this withdrawal.");
      }

      const balanceAfter = wallet.balance.minus(withdrawal.amount);

      const walletUpdate = await tx.wallet.updateMany({
        where: {
          id: wallet.id,
          status: WalletStatus.ACTIVE,
          balance: wallet.balance,
          reservedAmount: wallet.reservedAmount,
        },
        data: {
          balance: {
            decrement: withdrawal.amount,
          },
          reservedAmount: {
            decrement: withdrawal.amount,
          },
        },
      });

      if (walletUpdate.count !== 1) {
        throw new Error("Wallet changed. Please retry the payment confirmation.");
      }

      const operation = await tx.financialOperation.create({
        data: {
          type: FinancialOperationType.WITHDRAWAL,
          idempotencyKey: `withdrawal:${withdrawal.id}`,
          reference: withdrawal.id,
          description: `Withdrawal paid via ${withdrawal.method}`,
        },
      });

      const walletAccount = await tx.ledgerAccount.findUnique({
        where: { code: "PLAYER_MAIN_WALLET" },
      });

      const cashAccount = await tx.ledgerAccount.findUnique({
        where: { code: cashAccountCode(withdrawal.method) },
      });

      if (
        !walletAccount?.isActive ||
        !cashAccount?.isActive ||
        walletAccount.currency !== "ETB" ||
        cashAccount.currency !== "ETB"
      ) {
        throw new Error("Required active ETB ledger accounts are missing.");
      }

      if (walletAccount.type !== LedgerAccountType.LIABILITY) {
        throw new Error(
          "PLAYER_MAIN_WALLET must be a LIABILITY account.",
        );
      }

      if (cashAccount.type !== LedgerAccountType.ASSET) {
        throw new Error(
          `${cashAccount.code} must be an ASSET account.`,
        );
      }

      // Withdrawal accounting:
      // Debit player wallet liability; credit cash asset.
      await tx.ledgerEntry.createMany({
        data: [
          {
            operationId: operation.id,
            accountId: walletAccount.id,
            side: LedgerEntrySide.DEBIT,
            amount: withdrawal.amount,
            currency: "ETB",
            memo: "MAIN wallet withdrawal",
          },
          {
            operationId: operation.id,
            accountId: cashAccount.id,
            side: LedgerEntrySide.CREDIT,
            amount: withdrawal.amount,
            currency: "ETB",
            memo: `${withdrawal.method} withdrawal payment`,
          },
        ],
      });

      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          operationId: operation.id,
          type: FinancialOperationType.WITHDRAWAL,
          amount: withdrawal.amount,
          balanceBefore: wallet.balance,
          balanceAfter,
          description: `Withdrawal paid via ${withdrawal.method}`,
          reference: withdrawal.id,
        },
      });

      const updated = await tx.withdrawal.updateMany({
        where: {
          id: withdrawal.id,
          status: withdrawal.status,
          financialOperationId: null,
        },
        data: {
          status: WithdrawalStatus.PAID,
          financialOperationId: operation.id,
          reviewedByAdminId: input.adminId,
          completedAt: new Date(),
        },
      });

      if (updated.count !== 1) {
        throw new Error("Withdrawal status changed. Payment was not confirmed.");
      }

      await writeAuditLog(
          {
            adminId: input.adminId,
            action: "WITHDRAWAL_MARKED_PAID",
            entityType: "WITHDRAWAL",
            entityId: withdrawal.id,
            details: {
              method: withdrawal.method,
              amount: withdrawal.amount.toFixed(2),
              userId: withdrawal.userId,
              financialOperationId: operation.id,
              reservationReleased: true,
            },
          },
          tx,
        );

      return {
        id: withdrawal.id,
        status: WithdrawalStatus.PAID,
        amount: withdrawal.amount,
        financialOperationId: operation.id,
        balanceAfter,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
}

/**
 * Finance Admin rejects a withdrawal.
 * Only the reserved amount is released; the wallet balance is unchanged.
 */
export async function rejectWithdrawal(input: {
  withdrawalId: string;
  adminId: string;
  reason: string;
}) {
  const reason = input.reason.trim();

  if (!reason || reason.length > 500) {
    throw new Error("A rejection reason of up to 500 characters is required.");
  }

  return prisma.$transaction(
    async (tx) => {
      const withdrawal = await tx.withdrawal.findUnique({
        where: { id: input.withdrawalId },
      });

      if (!withdrawal) {
        throw new Error("Withdrawal not found.");
      }

      if (
        withdrawal.status !== WithdrawalStatus.PENDING &&
        withdrawal.status !== WithdrawalStatus.PROCESSING
      ) {
        throw new Error("This withdrawal has already been reviewed.");
      }

      if (withdrawal.financialOperationId) {
        throw new Error("A paid withdrawal cannot be rejected.");
      }

      const wallet = await tx.wallet.findUnique({
        where: {
          userId_type: {
            userId: withdrawal.userId,
            type: WalletType.MAIN,
          },
        },
      });

      if (!wallet || wallet.reservedAmount.lt(withdrawal.amount)) {
        throw new Error("Wallet reservation is inconsistent. Manual review required.");
      }

      const walletUpdate = await tx.wallet.updateMany({
        where: {
          id: wallet.id,
          reservedAmount: wallet.reservedAmount,
        },
        data: {
          reservedAmount: {
            decrement: withdrawal.amount,
          },
        },
      });

      if (walletUpdate.count !== 1) {
        throw new Error("Wallet changed. Please retry the rejection.");
      }

      const updated = await tx.withdrawal.updateMany({
        where: {
          id: withdrawal.id,
          status: withdrawal.status,
          financialOperationId: null,
        },
        data: {
          status: WithdrawalStatus.REJECTED,
          rejectionReason: reason,
          reviewedByAdminId: input.adminId,
          completedAt: new Date(),
        },
      });

      if (updated.count !== 1) {
        throw new Error("Withdrawal status changed. Please retry.");
      }

      await writeAuditLog(
        {
          adminId: input.adminId,
          action: "WITHDRAWAL_REJECTED",
          entityType: "WITHDRAWAL",
          entityId: withdrawal.id,
          severity: AuditSeverity.WARNING,
          details: {
            method: withdrawal.method,
            amount: withdrawal.amount.toFixed(2),
            userId: withdrawal.userId,
            reason,
            reservationReleased: true,
          },
        },
        tx,
      );

      return {
        id: withdrawal.id,
        status: WithdrawalStatus.REJECTED,
        amount: withdrawal.amount,
        reservationReleased: true,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
}

type AdminWithdrawalQuery = {
  status?: WithdrawalStatus;
  search?: string;
  page?: number;
  limit?: number;
};

/**
 * Admin withdrawal queue.
 * Supports server-side search and pagination.
 */
export async function getAdminWithdrawals(
  input: AdminWithdrawalQuery = {},
) {
  const page = Math.max(1, Math.floor(input.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(input.limit ?? 100)));
  const search = input.search?.trim().slice(0, 100) ?? "";

  const where: Prisma.WithdrawalWhereInput = {
    ...(input.status ? { status: input.status } : {}),
    ...(search
      ? {
          OR: [
            {
              destination: {
                contains: search,
                mode: "insensitive",
              },
            },
            {
              user: {
                is: {
                  telegramUserId: {
                    contains: search,
                  },
                },
              },
            },
            {
              user: {
                is: {
                  telegramUsername: {
                    contains: search,
                    mode: "insensitive",
                  },
                },
              },
            },
            {
              user: {
                is: {
                  firstName: {
                    contains: search,
                    mode: "insensitive",
                  },
                },
              },
            },
            {
              user: {
                is: {
                  lastName: {
                    contains: search,
                    mode: "insensitive",
                  },
                },
              },
            },
            {
              user: {
                is: {
                  phoneNumber: {
                    contains: search,
                  },
                },
              },
            },
          ],
        }
      : {}),
  };

  const [withdrawals, total] = await prisma.$transaction([
    prisma.withdrawal.findMany({
      where,
      select: {
        id: true,
        userId: true,
        method: true,
        amount: true,
        destination: true,
        status: true,
        rejectionReason: true,
        reviewedByAdminId: true,
        financialOperationId: true,
        requestedAt: true,
        completedAt: true,
        user: {
          select: {
            id: true,
            telegramUserId: true,
            telegramUsername: true,
            firstName: true,
            lastName: true,
            phoneNumber: true,
          },
        },
      },
      orderBy: [
        { requestedAt: "asc" },
        { id: "asc" },
      ],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.withdrawal.count({ where }),
  ]);

  return {
    withdrawals,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPreviousPage: page > 1,
    },
  };
}