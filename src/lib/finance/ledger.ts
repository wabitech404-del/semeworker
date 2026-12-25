
import "server-only";

import {
  Prisma,
} from "@/generated/prisma/client";

type LedgerEntryInput = {
  accountId: string;
  side: "DEBIT" | "CREDIT";
  amount: Prisma.Decimal;
  currency?: string;
  memo?: string;
};

export async function createLedgerEntries(
  tx: Prisma.TransactionClient,
  operationId: string,
  entries: LedgerEntryInput[],
) {
  if (!operationId.trim()) {
    throw new Error("A financial operation ID is required.");
  }

  if (!Array.isArray(entries) || entries.length < 2) {
    throw new Error("At least two ledger entries are required.");
  }

  let debits = new Prisma.Decimal(0);
  let credits = new Prisma.Decimal(0);

  const accountIds = new Set<string>();

  for (const entry of entries) {
    if (!entry.accountId.trim()) {
      throw new Error("A ledger account ID is required.");
    }

    if (entry.side !== "DEBIT" && entry.side !== "CREDIT") {
      throw new Error("Invalid ledger entry side.");
    }

    if (
      !entry.amount.isFinite() ||
      entry.amount.lte(0) ||
      entry.amount.decimalPlaces() > 2
    ) {
      throw new Error(
        "Ledger amounts must be positive ETB amounts with at most two decimal places.",
      );
    }

    const currency = entry.currency ?? "ETB";

    if (currency !== "ETB") {
      throw new Error("Unsupported ledger currency.");
    }

    accountIds.add(entry.accountId);

    if (entry.side === "DEBIT") {
      debits = debits.plus(entry.amount);
    } else {
      credits = credits.plus(entry.amount);
    }
  }

  if (!debits.equals(credits)) {
    throw new Error("Ledger entries are not balanced.");
  }

  const accounts = await tx.ledgerAccount.findMany({
    where: {
      id: { in: [...accountIds] },
    },
    select: {
      id: true,
      code: true,
      currency: true,
      isActive: true,
    },
  });

  const accountsById = new Map(
    accounts.map((account) => [account.id, account]),
  );

  for (const accountId of accountIds) {
    const account = accountsById.get(accountId);

    if (!account) {
      throw new Error(`Ledger account not found: ${accountId}`);
    }

    if (!account.isActive) {
      throw new Error(
        `Ledger account ${account.code} is inactive.`,
      );
    }

    if (account.currency !== "ETB") {
      throw new Error(
        `Ledger account ${account.code} has an unsupported currency.`,
      );
    }
  }

  return tx.ledgerEntry.createMany({
    data: entries.map((entry) => ({
      operationId,
      accountId: entry.accountId,
      side: entry.side,
      amount: entry.amount,
      currency: "ETB",
      memo: entry.memo?.trim() || null,
    })),
  });
}
