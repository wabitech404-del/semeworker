
import "server-only";

import { NextRequest, NextResponse } from "next/server";
import {
  DepositVerificationMode,
  PaymentMethod,
} from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/admin";

export const runtime = "nodejs";

function normalizeText(
  value: unknown,
  maxLength: number,
): string | null {
  if (typeof value !== "string") return null;

  const result = value.trim();

  if (!result || result.length > maxLength) return null;

  return result;
}

function maskAccountNumber(value: string): string {
  const visible = value.slice(-4);
  return `${"*".repeat(Math.max(4, value.length - visible.length))}${visible}`;
}

export async function GET() {
  const auth = await requireAdmin(["OWNER"]);

  if (!auth.ok) return auth.response;

  try {
    const accounts = await prisma.paymentAccountConfig.findMany({
      orderBy: { method: "asc" },
      select: {
        id: true,
        method: true,
        accountName: true,
        accountNumber: true,
        instructions: true,
        isEnabled: true,
        verificationMode: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({ accounts });
  } catch {
    return NextResponse.json(
      { error: "Unable to load payment account settings." },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  const auth = await requireAdmin(["OWNER"]);

  if (!auth.ok) return auth.response;

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 },
    );
  }

  const data = body as Record<string, unknown>;

  const method = data.method;
  const accountName = normalizeText(data.accountName, 120);
  const accountNumber = normalizeText(data.accountNumber, 80);
  const isEnabled = data.isEnabled;

  if (
    method !== PaymentMethod.TELEBIRR &&
    method !== PaymentMethod.CBE
  ) {
    return NextResponse.json(
      { error: "Select a valid payment method." },
      { status: 400 },
    );
  }

  if (!accountName || !accountNumber) {
    return NextResponse.json(
      { error: "Account name and account number are required." },
      { status: 400 },
    );
  }

  if (typeof isEnabled !== "boolean") {
    return NextResponse.json(
      { error: "isEnabled must be true or false." },
      { status: 400 },
    );
  }

  // Omitted mode means preserve the existing saved mode.
  const verificationModeProvided = Object.prototype.hasOwnProperty.call(
    data,
    "verificationMode",
  );

  let requestedVerificationMode:
    | DepositVerificationMode
    | undefined;

  if (verificationModeProvided) {
    if (
      data.verificationMode !== DepositVerificationMode.MANUAL &&
      data.verificationMode !== DepositVerificationMode.AUTOMATIC
    ) {
      return NextResponse.json(
        { error: "Select a valid deposit verification mode." },
        { status: 400 },
      );
    }

    requestedVerificationMode =
      data.verificationMode as DepositVerificationMode;
  }

  // Preserve instructions if an older client omits this property.
  const instructionsProvided = Object.prototype.hasOwnProperty.call(
    data,
    "instructions",
  );

  let instructions: string | null | undefined;

  if (instructionsProvided) {
    if (data.instructions === null) {
      instructions = null;
    } else if (typeof data.instructions === "string") {
      instructions = data.instructions.trim() || null;

      if (instructions && instructions.length > 1000) {
        return NextResponse.json(
          { error: "Payment instructions are too long." },
          { status: 400 },
        );
      }
    } else {
      return NextResponse.json(
        { error: "Invalid payment instructions." },
        { status: 400 },
      );
    }
  }

  try {
    const account = await prisma.$transaction(async (tx) => {
      const previous = await tx.paymentAccountConfig.findUnique({
        where: { method },
        select: {
          id: true,
          accountName: true,
          accountNumber: true,
          isEnabled: true,
          verificationMode: true,
        },
      });

      const saved = await tx.paymentAccountConfig.upsert({
        where: { method },
        create: {
          method,
          accountName,
          accountNumber,
          instructions: instructions ?? null,
          isEnabled,
          verificationMode:
            requestedVerificationMode ??
            DepositVerificationMode.MANUAL,
        },
        update: {
          accountName,
          accountNumber,
          isEnabled,
          ...(instructionsProvided ? { instructions } : {}),
          ...(requestedVerificationMode
            ? { verificationMode: requestedVerificationMode }
            : {}),
        },
        select: {
          id: true,
          method: true,
          accountName: true,
          accountNumber: true,
          instructions: true,
          isEnabled: true,
          verificationMode: true,
          updatedAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          adminId: auth.admin.id,
          action: "PAYMENT_ACCOUNT_UPDATED",
          entityType: "PAYMENT_ACCOUNT",
          entityId: saved.id,
          details: {
            method: saved.method,
            before: previous
              ? {
                  accountName: previous.accountName,
                  accountNumberMasked: maskAccountNumber(
                    previous.accountNumber,
                  ),
                  isEnabled: previous.isEnabled,
                  verificationMode: previous.verificationMode,
                }
              : null,
            after: {
              accountName: saved.accountName,
              accountNumberMasked: maskAccountNumber(
                saved.accountNumber,
              ),
              isEnabled: saved.isEnabled,
              verificationMode: saved.verificationMode,
            },
          },
        },
      });

      return saved;
    });

    return NextResponse.json({
      message: "Payment account settings saved successfully.",
      account,
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to save payment account settings." },
      { status: 500 },
    );
  }
}
