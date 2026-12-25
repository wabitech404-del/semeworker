import { NextRequest, NextResponse } from "next/server";
import { PaymentMethod } from "@/generated/prisma/client";
import { getCurrentPlayer } from "@/lib/auth/sessions";
import {
  createDepositRequest,
  getPlayerDeposits,
} from "@/lib/finance/deposit-service";
import { matchIncomingPayment } from "@/lib/finance/deposit-matching-service";
import { parsePlayerDepositSms } from "@/lib/finance/player-deposit-sms-parser";
import { encryptDepositSms } from "@/lib/finance/deposit-sms-encryption";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

function toCents(value: string | number): number {
  const amount = Number(value);

  if (!Number.isFinite(amount) || amount <= 0) {
    return NaN;
  }

  return Math.round(amount * 100);
}

export async function GET() {
  try {
    const player = await getCurrentPlayer();

    if (!player) {
      return jsonError("Authentication required.", 401);
    }

    const deposits = await getPlayerDeposits(player.id);

    return NextResponse.json({ deposits });
  } catch (error) {
    console.error("Player deposit history retrieval failed:", error);
    return jsonError("Unable to retrieve deposits.", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const player = await getCurrentPlayer();

    if (!player) {
      return jsonError("Authentication required.", 401);
    }

    const rawBody = await request.text();

    if (!rawBody || Buffer.byteLength(rawBody, "utf8") > 12_000) {
      return jsonError("Invalid or excessively large deposit request.", 400);
    }

    let body: unknown;

    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonError("Invalid request data.", 400);
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonError("Invalid deposit information.", 400);
    }

    const input = body as Record<string, unknown>;

    if (
      typeof input.method !== "string" ||
      !Object.values(PaymentMethod).includes(input.method as PaymentMethod)
    ) {
      return jsonError("Please select a valid payment method.", 400);
    }

    const method = input.method as PaymentMethod;
    const amount = typeof input.amount === "string" ? input.amount.trim() : "";
    const transactionId =
      typeof input.transactionId === "string" ? input.transactionId.trim() : "";
    const smsMessage =
      typeof input.smsMessage === "string" ? input.smsMessage.trim() : "";

    if (!transactionId && !smsMessage) {
      return jsonError(
        "Please enter the transaction ID or paste the payment confirmation SMS.",
        400,
      );
    }

    if (smsMessage && (smsMessage.length < 15 || smsMessage.length > 5_000)) {
      return jsonError(
        "Please paste the complete payment confirmation SMS.",
        400,
      );
    }

    const parserInput = transactionId || smsMessage;

    let parsedSms;
    try {
      parsedSms = parsePlayerDepositSms({
        method,
        input: parserInput,
      });
    } catch (e) {
      return jsonError(
        e instanceof Error ? e.message : "Unable to read payment confirmation.",
        400,
      );
    }

    if (parsedSms.method && parsedSms.method !== method) {
      return jsonError(
        "The selected payment method does not match the payment confirmation.",
        400,
      );
    }

    let amountToStore = amount;

    if (!amountToStore && parsedSms.transactionRef) {
      const incoming = await prisma.incomingPayment.findUnique({
        where: {
          method_providerTransactionId: {
            method,
            providerTransactionId: parsedSms.transactionRef,
          },
        },
        select: { amount: true },
      });

      if (!incoming) {
        return jsonError(
          "No matching payment was found for this transaction ID yet. " +
            "If you just paid, wait a moment and try again, or submit the full SMS.",
          404,
        );
      }

      amountToStore = incoming.amount.toString();
    }

    if (!amountToStore && parsedSms.amount) {
      amountToStore = String(parsedSms.amount).trim();
    }

    if (!amountToStore) {
      return jsonError("Enter a valid deposit amount.", 400);
    }

    const enteredCents = toCents(amountToStore);

    if (!Number.isSafeInteger(enteredCents)) {
      return jsonError("Enter a valid deposit amount.", 400);
    }

    if (
      amount &&
      parsedSms.amount !== undefined &&
      parsedSms.amount !== null &&
      String(parsedSms.amount).trim() !== ""
    ) {
      const smsCents = toCents(parsedSms.amount);

      if (!Number.isSafeInteger(smsCents) || smsCents !== enteredCents) {
        return jsonError(
          "The amount you entered does not match the amount in the SMS.",
          400,
        );
      }
    }

    // Encrypt the original SMS only when provided.
    // Never store the player's pasted SMS as a trusted IncomingPayment.
    const transactionMessageEncrypted = smsMessage
      ? encryptDepositSms(smsMessage)
      : null;

    const deposit = await createDepositRequest({
      userId: player.id,
      method,
      amount: amountToStore,
      transactionRef: parsedSms.transactionRef ?? null,
      transactionMessageEncrypted,
    });

    let matchingResult: {
      status: string;
      approval?: string | null;
      reason?: string | null;
    } | null = null;

    // Only formats with a genuine provider transaction ID can be
    // automatically matched against an independently received SMS.
    if (parsedSms.automaticMatchEligible && parsedSms.transactionRef) {
      try {
        const incomingPayment = await prisma.incomingPayment.findUnique({
          where: {
            method_providerTransactionId: {
              method,
              providerTransactionId: parsedSms.transactionRef,
            },
          },
          select: {
            id: true,
          },
        });

        if (incomingPayment) {
          matchingResult = await matchIncomingPayment(incomingPayment.id);
        }
      } catch (error) {
        console.error(
          `Deposit matching failed for deposit ${deposit.id}:`,
          error,
        );
      }
    }

    const updatedDeposit = await prisma.deposit.findUnique({
      where: {
        id: deposit.id,
      },
      select: {
        id: true,
        method: true,
        amount: true,
        transactionRef: true,
        status: true,
        submittedAt: true,
        reviewedAt: true,
      },
    });

    const approved = updatedDeposit?.status === "APPROVED";

    let verificationStatus: string;
    let verificationMessage: string;

    if (approved) {
      verificationStatus = "APPROVED";
      verificationMessage =
        "Payment verified and credited to your PLAY Wallet.";
    } else if (parsedSms.manualReview) {
      verificationStatus = "MANUAL_REVIEW";
      verificationMessage =
        "Your payment details were received. This SMS format could not be " +
        "read automatically, so Finance Admin will verify it manually.";
    } else if (!parsedSms.automaticMatchEligible) {
      verificationStatus = "MANUAL_REVIEW";
      verificationMessage =
        "Your payment details were received and require manual verification.";
    } else if (matchingResult?.status === "AMBIGUOUS") {
      verificationStatus = "MANUAL_REVIEW";
      verificationMessage =
        "Your payment details were received. Manual verification is required.";
    } else if (matchingResult?.status === "MATCHED") {
      verificationStatus = "PENDING";
      verificationMessage =
        "Your payment was matched and is waiting for approval.";
    } else {
      verificationStatus = "WAITING_FOR_SMS_BRIDGE";
      verificationMessage =
        "Deposit request received. We are waiting for the independently received payment SMS.";
    }

    return NextResponse.json(
      {
        success: true,
        deposit: updatedDeposit ?? deposit,
        verification: {
          status: verificationStatus,
          message: verificationMessage,
          matchingStatus: matchingResult?.status ?? null,
          reason: matchingResult?.reason ?? null,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to submit deposit.";

    const duplicate =
      message.includes("Unique constraint") || message.includes("P2002");

    if (duplicate) {
      return jsonError(
        "This payment transaction has already been submitted.",
        409,
      );
    }

    console.error("Player deposit submission failed:", error);

    return jsonError(
      message || "Unable to submit deposit.",
      400,
    );
  }
}