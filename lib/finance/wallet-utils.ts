import { Prisma } from "@/generated/prisma/client";

export function getMoneyAvailable(
  balance: Prisma.Decimal,
  reservedAmount: Prisma.Decimal,
): Prisma.Decimal {
  const available = balance.minus(reservedAmount);

  if (available.lt(0)) {
    throw new Error("Wallet balance cannot be below its reserved amount.");
  }

  return available;
}