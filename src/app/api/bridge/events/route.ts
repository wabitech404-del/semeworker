
import "server-only";

import {
  createHash,
  verify as verifySignature,
} from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import {
  IncomingPaymentStatus,
  PaymentMethod,
  Prisma,
} from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { parseIncomingPaymentSms } from "@/lib/finance/incoming-sms-parser";
import { matchIncomingPayment } from "@/lib/finance/deposit-matching-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PATH = "/api/bridge/events";
const MAX_BODY_BYTES = 12_000;
const MAX_MESSAGE_LENGTH = 5_000;
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;
const NONCE_TTL_MS = 10 * 60 * 1000;

function response(message: string, status: number) {
  return NextResponse.json(
    { success: false, message },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function maskedAccountMatches(
  maskedAccount: string,
  configuredAccount: string,
): boolean {
  const configured = configuredAccount.replace(/\D/g, "");
  const lastStarIndex = maskedAccount.lastIndexOf("*");

  const visibleSuffix = maskedAccount
    .slice(lastStarIndex + 1)
    .replace(/\D/g, "");

  return Boolean(
    configured &&
      visibleSuffix &&
      configured.endsWith(visibleSuffix),
  );
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export async function POST(request: NextRequest) {
  // Enforce a small request size before reading the body.
  const contentLength = Number(
    request.headers.get("content-length") ?? "0",
  );

  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_BODY_BYTES
  ) {
    return response("Request body is too large.", 413);
  }

  let rawBody: string;

  try {
    rawBody = await request.text();
  } catch {
    return response("Could not read request body.", 400);
  }

  if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
    return response("Request body is too large.", 413);
  }

  // Read authentication headers.
  const deviceId = request.headers.get("x-bridge-device-id");
  const timestampHeader = request.headers.get("x-bridge-timestamp");
  const nonce = request.headers.get("x-bridge-nonce");
  const signatureHeader = request.headers.get("x-bridge-signature");

  if (
    !deviceId ||
    !timestampHeader ||
    !nonce ||
    !signatureHeader
  ) {
    return response("Missing device authentication headers.", 401);
  }

  if (
    !/^[0-9a-f-]{36}$/i.test(deviceId) ||
    !/^\d{13}$/.test(timestampHeader) ||
    !/^[A-Za-z0-9_-]{22,64}$/.test(nonce) ||
    signatureHeader.length > 512
  ) {
    return response("Invalid authentication headers.", 401);
  }

  const requestTimestamp = Number(timestampHeader);
  const now = Date.now();

  if (
    !Number.isSafeInteger(requestTimestamp) ||
    Math.abs(now - requestTimestamp) > MAX_CLOCK_SKEW_MS
  ) {
    return response("Request timestamp expired. Retry with a new signature.", 401);
  }

  // Read the registered public key.
  const device = await prisma.bridgeDevice.findUnique({
    where: { id: deviceId },
    select: {
      id: true,
      publicKey: true,
      status: true,
    },
  });

  if (!device || device.status !== "ACTIVE") {
    return response("Bridge device is not authorized.", 403);
  }

  // The signature covers the exact raw request body.
  const bodyHash = createHash("sha256")
    .update(rawBody, "utf8")
    .digest("hex");

  const canonicalMessage = [
    "TENKIR_BRIDGE_EVENT_V1",
    "POST",
    PATH,
    deviceId,
    timestampHeader,
    nonce,
    bodyHash,
  ].join("\n");

  let signatureValid = false;

  try {
    signatureValid = verifySignature(
      "sha256",
      Buffer.from(canonicalMessage, "utf8"),
      device.publicKey,
      Buffer.from(signatureHeader, "base64"),
    );
  } catch {
    signatureValid = false;
  }

  if (!signatureValid) {
    return response("Invalid device signature.", 401);
  }

  // Validate the payload only after authenticating the device.
  let payload: unknown;

  try {
    payload = JSON.parse(rawBody);
  } catch {
    return response("Request body must contain valid JSON.", 400);
  }

  if (
    !payload ||
    typeof payload !== "object" ||
    Array.isArray(payload)
  ) {
    return response("Request body must be a JSON object.", 400);
  }

  const data = payload as Record<string, unknown>;

  if (
    typeof data.senderAddress !== "string" ||
    typeof data.message !== "string" ||
    typeof data.receivedAt !== "number" ||
    !Number.isSafeInteger(data.receivedAt)
  ) {
    return response(
      "senderAddress, message and receivedAt are required.",
      400,
    );
  }

  const sender = cleanText(data.senderAddress);
  const message = cleanText(data.message);
  const receivedAt = new Date(data.receivedAt);

  if (
    !sender ||
    !message ||
    message.length > MAX_MESSAGE_LENGTH ||
    Number.isNaN(receivedAt.getTime())
  ) {
    return response("Invalid SMS payload.", 400);
  }

  if (
    receivedAt.getTime() > now + MAX_CLOCK_SKEW_MS ||
    receivedAt.getTime() < now - 30 * 24 * 60 * 60 * 1000
  ) {
    return response("SMS received time is outside the accepted range.", 400);
  }

  // Use the configured sender allowlist.
  const allowedSenders = new Set(
    (process.env.SMS_ALLOWED_SENDERS ?? "")
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  );

  if (
    allowedSenders.size === 0 ||
    !allowedSenders.has(sender.toLowerCase())
  ) {
    return response("SMS sender is not allowed.", 403);
  }

  // Telebirr sender is 127. Other configured senders use CBE parsing.
  const method =
    sender.toLowerCase() === "127"
      ? PaymentMethod.TELEBIRR
      : PaymentMethod.CBE;

  let parsed;

  try {
    parsed = parseIncomingPaymentSms({
      method,
      message,
    });
  } catch {
    // A validly signed but unsupported SMS is accepted as safely ignored.
    // Consume its nonce so the same signed request cannot be replayed.
    try {
      await prisma.$transaction(async (tx) => {
        await tx.bridgeRequestNonce.create({
          data: {
            deviceId,
            nonce,
            expiresAt: new Date(now + NONCE_TTL_MS),
          },
        });

        await tx.bridgeDevice.update({
          where: { id: deviceId },
          data: { lastSeenAt: new Date(now) },
        });
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        return response("Request replay detected.", 409);
      }
      return response("Could not record request nonce.", 500);
    }

    return NextResponse.json(
      {
        success: true,
        accepted: true,
        status: "IGNORED",
        message: "SMS is not a supported incoming payment notification.",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  // Check provider transaction time against SMS receipt time.
  if (parsed.transactionAt) {
    const difference =
      receivedAt.getTime() - parsed.transactionAt.getTime();

    if (
      difference < -MAX_CLOCK_SKEW_MS ||
      difference > 30 * 24 * 60 * 60 * 1000
    ) {
      return response("Transaction date is outside the accepted range.", 400);
    }
  }

  const paymentAccount = await prisma.paymentAccountConfig.findUnique({
    where: { method: parsed.method },
  });

  if (!paymentAccount || !paymentAccount.isEnabled) {
    return response("This payment method is not enabled.", 400);
  }

  // CBE Bank has a masked destination account. Verify its visible suffix.
  if (
    parsed.format === "CBE_BANK_RECEIVED" &&
    (!parsed.receiverAccountMasked ||
      !maskedAccountMatches(
        parsed.receiverAccountMasked,
        paymentAccount.accountNumber,
      ))
  ) {
    return response(
      "The receiving account does not match the configured CBE account.",
      422,
    );
  }

  let incomingPaymentId: string;
  let duplicate = false;

  try {
    // Claim the nonce and persist the payment. The nonce is unique per device.
    const incoming = await prisma.$transaction(async (tx) => {
      await tx.bridgeRequestNonce.create({
        data: {
          deviceId,
          nonce,
          expiresAt: new Date(now + NONCE_TTL_MS),
        },
      });

      await tx.bridgeDevice.update({
        where: { id: deviceId },
        data: { lastSeenAt: new Date(now) },
      });

      return tx.incomingPayment.create({
        data: {
          method: parsed.method,
          providerTransactionId: parsed.providerTransactionId,
          senderPhone: parsed.senderPhone,
          senderName: parsed.senderName,
          receiverAccount: paymentAccount.accountNumber,
          amount: new Prisma.Decimal(parsed.amount),
          currency: "ETB",
          transactionAt: parsed.transactionAt ?? receivedAt,
          status: IncomingPaymentStatus.UNMATCHED,
          rawPayload: {
            source: "ANDROID_SMS_BRIDGE",
            deviceId,
            smsSender: sender,
            message,
            bridgeReceivedAt: receivedAt.toISOString(),
            format: parsed.format,
            recipientName: parsed.recipientName,
            senderAccount: parsed.senderAccount,
            receiverAccountMasked: parsed.receiverAccountMasked,
            transactionAtSource: parsed.transactionAtSource,
            receiptToken: parsed.receiptToken,
          },
        },
        select: { id: true },
      });
    });

    incomingPaymentId = incoming.id;
  } catch (error) {
    if (isUniqueViolation(error)) {
      // A reused nonce is a replay, not a payment duplicate.
      const nonceExists = await prisma.bridgeRequestNonce.findUnique({
        where: {
          deviceId_nonce: { deviceId, nonce },
        },
        select: { id: true },
      });

      if (nonceExists) {
        return response("Request replay detected.", 409);
      }

      // A provider transaction duplicate is safe to retry matching.
      const existing = await prisma.incomingPayment.findUnique({
        where: {
          method_providerTransactionId: {
            method: parsed.method,
            providerTransactionId: parsed.providerTransactionId,
          },
        },
        select: { id: true },
      });

      if (!existing) {
        return response("Duplicate payment could not be located.", 409);
      }

      incomingPaymentId = existing.id;
      duplicate = true;
    } else {
      console.error("Bridge payment ingestion failed.", error);
      return response("Could not record payment notification.", 500);
    }
  }

  try {
    const matching = await matchIncomingPayment(incomingPaymentId);

    return NextResponse.json(
      {
        success: true,
        accepted: true,
        duplicate,
        incomingPaymentId,
        depositId: matching.depositId,
        status: matching.status,
        approval: matching.approval,
        method: parsed.method,
        format: parsed.format,
        amount: parsed.amount,
        message:
          matching.approval === "APPROVED"
            ? "Deposit automatically approved."
            : matching.status === "MATCHED"
              ? "Payment matched and awaiting approval."
              : matching.status === "AMBIGUOUS"
                ? "Payment requires manual review."
                : "Payment recorded and awaiting deposit matching.",
      },
      {
        status: duplicate ? 200 : 201,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.error("Bridge payment matching failed.", error);
    return response(
      "Payment was recorded, but matching failed. It can be retried safely.",
      500,
    );
  }
}
