import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth/sessions";

export const dynamic = "force-dynamic";

function toNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  return Number(String(value));
}

function accountBalance(
  type: string,
  debit: number,
  credit: number,
): number {
  switch (type) {
    case "ASSET":
    case "EXPENSE":
      return debit - credit;

    case "LIABILITY":
    case "EQUITY":
    case "REVENUE":
      return credit - debit;

    default:
      return 0;
  }
}

export async function GET() {
  try {
    const admin = await getCurrentAdmin();

    if (!admin) {
      return NextResponse.json(
        { error: "Unauthorized." },
        { status: 401 },
      );
    }

    if (
      admin.role !== "OWNER" &&
      admin.role !== "FINANCE_ADMIN"
    ) {
      return NextResponse.json(
        { error: "You do not have permission to view financial records." },
        { status: 403 },
      );
    }

    const [
      walletGroups,
      recentWalletTransactions,
      ledgerAccounts,
      ledgerGroups,
      recentLedgerEntries,
    ] = await Promise.all([
      prisma.wallet.groupBy({
        by: ["type", "status"],
        _sum: {
          balance: true,
          reservedAmount: true,
        },
        _count: {
          _all: true,
        },
      }),

      prisma.walletTransaction.findMany({
        take: 20,
        orderBy: {
          createdAt: "desc",
        },
        select: {
          id: true,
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
              user: {
                select: {
                  id: true,
                  telegramUserId: true,
                  telegramUsername: true,
                  phoneNumber: true,
                },
              },
            },
          },
        },
      }),

      prisma.ledgerAccount.findMany({
        orderBy: {
          code: "asc",
        },
        select: {
          id: true,
          code: true,
          name: true,
          type: true,
          currency: true,
          isActive: true,
          isSystem: true,
        },
      }),

      prisma.ledgerEntry.groupBy({
        by: ["accountId", "side"],
        _sum: {
          amount: true,
        },
      }),

      prisma.ledgerEntry.findMany({
        take: 20,
        orderBy: {
          createdAt: "desc",
        },
        select: {
          id: true,
          operationId: true,
          accountId: true,
          side: true,
          amount: true,
          currency: true,
          memo: true,
          createdAt: true,
        },
      }),
    ]);

    const wallets = {
      MAIN: {
        balance: 0,
        reserved: 0,
        available: 0,
        count: 0,
      },
      PLAY: {
        balance: 0,
        reserved: 0,
        available: 0,
        count: 0,
      },
    };

    const walletStatuses = {
      ACTIVE: 0,
      FROZEN: 0,
      CLOSED: 0,
    };

    for (const group of walletGroups) {
      const balance = toNumber(group._sum.balance);
      const reserved = toNumber(group._sum.reservedAmount);

      wallets[group.type].balance += balance;
      wallets[group.type].reserved += reserved;
      wallets[group.type].available += balance - reserved;
      wallets[group.type].count += group._count._all;

      walletStatuses[group.status] += group._count._all;
    }

    const ledgerTotals = new Map<
      string,
      { debit: number; credit: number }
    >();

    for (const group of ledgerGroups) {
      const current = ledgerTotals.get(group.accountId) ?? {
        debit: 0,
        credit: 0,
      };

      if (group.side === "DEBIT") {
        current.debit += toNumber(group._sum.amount);
      } else {
        current.credit += toNumber(group._sum.amount);
      }

      ledgerTotals.set(group.accountId, current);
    }

    const ledger = ledgerAccounts.map((account) => {
      const totals = ledgerTotals.get(account.id) ?? {
        debit: 0,
        credit: 0,
      };

      return {
        id: account.id,
        code: account.code,
        name: account.name,
        type: account.type,
        currency: account.currency,
        isActive: account.isActive,
        isSystem: account.isSystem,
        debit: totals.debit,
        credit: totals.credit,
        balance: accountBalance(
          account.type,
          totals.debit,
          totals.credit,
        ),
      };
    });

    const totalDebits = ledger.reduce(
      (sum, account) => sum + account.debit,
      0,
    );

    const totalCredits = ledger.reduce(
      (sum, account) => sum + account.credit,
      0,
    );

    const accountMap = new Map(
      ledgerAccounts.map((account) => [
        account.id,
        {
          code: account.code,
          name: account.name,
          type: account.type,
        },
      ]),
    );

    const operationIds = [
      ...new Set(recentLedgerEntries.map((entry) => entry.operationId)),
    ];

    const operations = operationIds.length
      ? await prisma.financialOperation.findMany({
          where: {
            id: {
              in: operationIds,
            },
          },
          select: {
            id: true,
            type: true,
            description: true,
            reference: true,
          },
        })
      : [];

    const operationMap = new Map(
      operations.map((operation) => [
        operation.id,
        operation,
      ]),
    );

    return NextResponse.json(
      {
        generatedAt: new Date().toISOString(),

        wallets: {
          totals: wallets,
          statuses: walletStatuses,
          totalBalance:
            wallets.MAIN.balance + wallets.PLAY.balance,
          totalReserved:
            wallets.MAIN.reserved + wallets.PLAY.reserved,
          totalAvailable:
            wallets.MAIN.available + wallets.PLAY.available,
        },

        ledger: {
          accounts: ledger,
          totalDebits,
          totalCredits,
          difference: totalDebits - totalCredits,
          isBalanced:
            Math.abs(totalDebits - totalCredits) < 0.005,
          activeAccounts: ledgerAccounts.filter(
            (account) => account.isActive,
          ).length,
          inactiveAccounts: ledgerAccounts.filter(
            (account) => !account.isActive,
          ).length,
        },

        recentWalletTransactions:
          recentWalletTransactions.map((transaction) => ({
            id: transaction.id,
            type: transaction.type,
            walletType: transaction.wallet.type,
            amount: transaction.amount.toString(),
            balanceBefore: transaction.balanceBefore.toString(),
            balanceAfter: transaction.balanceAfter.toString(),
            description: transaction.description,
            reference: transaction.reference,
            createdAt: transaction.createdAt.toISOString(),
            player: {
              id: transaction.wallet.user.id,
              telegramUserId: transaction.wallet.user.telegramUserId,
              username: transaction.wallet.user.telegramUsername,
              phoneNumber: transaction.wallet.user.phoneNumber,
            },
          })),

        recentLedgerEntries: recentLedgerEntries.map((entry) => {
          const account = accountMap.get(entry.accountId);
          const operation = operationMap.get(entry.operationId);

          return {
            id: entry.id,
            operationId: entry.operationId,
            operationType: operation?.type ?? null,
            operationDescription:
              operation?.description ?? null,
            operationReference:
              operation?.reference ?? null,
            accountCode: account?.code ?? "UNKNOWN",
            accountName: account?.name ?? "Unknown account",
            accountType: account?.type ?? null,
            side: entry.side,
            amount: entry.amount.toString(),
            currency: entry.currency,
            memo: entry.memo,
            createdAt: entry.createdAt.toISOString(),
          };
        }),
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      },
    );
  } catch (error) {
    console.error("[ADMIN_FINANCE_OVERVIEW_GET]", error);

    return NextResponse.json(
      { error: "Unable to load financial overview." },
      { status: 500 },
    );
  }
}