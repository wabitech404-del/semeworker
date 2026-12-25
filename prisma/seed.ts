import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";

import {
  LedgerAccountType,
  PrismaClient,
} from "../src/generated/prisma/client";
import argon2 from "argon2";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not configured for seeding.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const accounts = [
  // Assets
  {
    code: "CASH_CLEARING",
    name: "Cash clearing",
    type: LedgerAccountType.ASSET,
  },
  {
    code: "TELEBIRR_CASH",
    name: "Telebirr cash",
    type: LedgerAccountType.ASSET,
  },
  {
    code: "CBE_CASH",
    name: "CBE cash",
    type: LedgerAccountType.ASSET,
  },

  // Player wallet liabilities
  {
    code: "PLAYER_PLAY_WALLET",
    name: "Player Play Wallet liability",
    type: LedgerAccountType.LIABILITY,
  },
  {
    code: "PLAYER_MAIN_WALLET",
    name: "Player Main Wallet liability",
    type: LedgerAccountType.LIABILITY,
  },
  {
    code: "LIABILITY_WITHDRAWAL_RESERVED",
    name: "Reserved withdrawals liability",
    type: LedgerAccountType.LIABILITY,
  },
  {
    code: "LIABILITY_PRIZE_CARRY_FORWARD",
    name: "Prize carry-forward liability",
    type: LedgerAccountType.LIABILITY,
  },

  // Revenue
  {
    code: "CARD_SALES_REVENUE",
    name: "Card sales revenue",
    type: LedgerAccountType.REVENUE,
  },
  {
    code: "REVENUE_PLATFORM_FEES",
    name: "Platform revenue",
    type: LedgerAccountType.REVENUE,
  },

  // Expenses
  {
    code: "PRIZE_EXPENSE",
    name: "Prize payout expense",
    type: LedgerAccountType.EXPENSE,
  },
  {
    code: "PROMO_EXPENSE",
    name: "Promotional reward expense",
    type: LedgerAccountType.EXPENSE,
  },
  {
    code: "REFERRAL_EXPENSE",
    name: "Referral reward expense",
    type: LedgerAccountType.EXPENSE,
  },
  {
    code: "LEADERBOARD_REWARD_EXPENSE",
    name: "Leaderboard reward expense",
    type: LedgerAccountType.EXPENSE,
  },
] satisfies {
  code: string;
  name: string;
  type: LedgerAccountType;
}[];

async function seedInitialOwner() {
  const email = process.env.INITIAL_OWNER_EMAIL?.trim().toLowerCase();
  const password = process.env.INITIAL_OWNER_PASSWORD;

  if (!email || !password) {
    throw new Error(
      "INITIAL_OWNER_EMAIL and INITIAL_OWNER_PASSWORD must be configured.",
    );
  }

  if (
    email.length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new Error("INITIAL_OWNER_EMAIL is invalid.");
  }

  if (password.length < 12 || password.length > 128) {
    throw new Error(
      "INITIAL_OWNER_PASSWORD must be between 12 and 128 characters.",
    );
  }

  const existingOwner = await prisma.adminUser.findUnique({
    where: { email },
  });

  if (existingOwner) {
    console.log(`Admin account already exists: ${email}`);
    return;
  }

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  });

  await prisma.adminUser.create({
    data: {
      email,
      passwordHash,
      role: "OWNER",
      isActive: true,
      twoFactorEnabled: false,
    },
  });

  console.log(`Initial Owner account created: ${email}`);
  console.log("Owner must complete secure two-factor enrollment before login.");
}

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

  await seedInitialOwner();

  console.log("Seeding completed successfully.");
}

main()
  .catch((e) => {
    console.error("Error during seeding:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });