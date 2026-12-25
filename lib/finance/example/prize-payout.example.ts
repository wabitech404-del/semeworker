import {
  FinancialOperationType,
  LedgerEntrySide,
  Prisma,
} from "@/generated/prisma/client";

import { postWalletOperation } from "@/lib/finance/wallet-posting";

await postWalletOperation({
  type: FinancialOperationType.PRIZE_PAYOUT,
  idempotencyKey: "prize-round-100-card-200",
  description: "Bingo prize payout",
  walletChanges: [
    {
      walletId: "PLAYER_MAIN_WALLET_ID",
      direction: "CREDIT",
      amount: new Prisma.Decimal("10.00"),
    },
  ],
  counterEntries: [
    {
      accountCode: "PRIZE_EXPENSE",
      side: LedgerEntrySide.DEBIT,
      amount: new Prisma.Decimal("10.00"),
    },
  ],
});