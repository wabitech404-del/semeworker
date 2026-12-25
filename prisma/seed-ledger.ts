import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  LedgerAccountType,
  PrismaClient,
} from "../src/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not configured.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const accounts = [
  {
    code: "CASH_CLEARING",
    name: "Cash Clearing",
    type: LedgerAccountType.ASSET,
  },
  {
    code: "TELEBIRR_CASH",
    name: "Telebirr Cash",
    type: LedgerAccountType.ASSET,
  },
  {
  code: "LEADERBOARD_REWARD_EXPENSE",
  name: "Leaderboard Reward Expense",
  type: LedgerAccountType.EXPENSE,
},
  {
    code: "CBE_CASH",
    name: "CBE Cash",
    type: LedgerAccountType.ASSET,
  },
  {
    code: "PLAYER_MAIN_WALLET",
    name: "Player Main Wallet Liability",
    type: LedgerAccountType.LIABILITY,
  },
  {
    code: "PLAYER_PLAY_WALLET",
    name: "Player Play Wallet Liability",
    type: LedgerAccountType.LIABILITY,
  },
  {
    code: "CARD_SALES_REVENUE",
    name: "Bingo Card Sales Revenue",
    type: LedgerAccountType.REVENUE,
  },
  {
    code: "PRIZE_EXPENSE",
    name: "Player Prize Expense",
    type: LedgerAccountType.EXPENSE,
  },
  {
    code: "PROMO_EXPENSE",
    name: "Promotional Credit Expense",
    type: LedgerAccountType.EXPENSE,
  },
  {
    code: "REFERRAL_EXPENSE",
    name: "Referral Reward Expense",
    type: LedgerAccountType.EXPENSE,
  },
] satisfies {
  code: string;
  name: string;
  type: LedgerAccountType;
}[];

async function main() {
  for (const account of accounts) {
    await prisma.ledgerAccount.upsert({
      where: { code: account.code },
      update: {
        name: account.name,
        type: account.type,
        currency: "ETB",
        isSystem: true,
        isActive: true,
      },
      create: {
        ...account,
        currency: "ETB",
        isSystem: true,
        isActive: true,
      },
    });
  }

  console.log("Ledger accounts seeded successfully.");
}

main()
  .catch((error) => {
    console.error("Ledger seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });