import { Prisma } from "@/generated/prisma/client";

export function toMoney(value: string): Prisma.Decimal {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) {
    throw new Error("Invalid money amount.");
  }

  const amount = new Prisma.Decimal(value);

  if (amount.lte(0)) {
    throw new Error("Amount must be greater than zero.");
  }

  return amount;
}

export function addMoney(
  first: Prisma.Decimal,
  second: Prisma.Decimal,
): Prisma.Decimal {
  return first.plus(second);
}

export function subtractMoney(
  first: Prisma.Decimal,
  second: Prisma.Decimal,
): Prisma.Decimal {
  return first.minus(second);
}

export function formatMoney(amount: Prisma.Decimal): string {
  return amount.toFixed(2);
}