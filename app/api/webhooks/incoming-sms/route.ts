
import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { matchIncomingPayment } from "@/lib/finance/deposit-matching-service";
import {
  IncomingPaymentStatus,
  PaymentMethod,
  Prisma,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 12_000;
const MAX_MESSAGE_LENGTH = 8_000;
const ETHIOPIA_UTC_OFFSET_HOURS = 3;

type ParsedSms = {
  method: PaymentMethod;
  format: "TELEBIRR_RECEIVED" | "CBE_BIRR_RECEIVED" | "CBE_BANK_RECEIVED";
  amount: string;
  providerTransactionId: string;
  senderName: string | null;
  senderPhone: string | null;
  senderAccount: string | null;
  receiverAccount: string | null;
  recipientName: string | null;
  transactionAt: Date | null;
  transactionAtSource: "SMS_MESSAGE" | "BRIDGE_RECEIVED_AT";
  receiptToken: string | null;
};

type BridgePayload = {
  sender?: unknown;
  message?: unknown;
  timestamp?: unknown;
};

function jsonError(message: string, status: number) {
  return NextResponse.json({ success: false, message }, { status });
}

function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function normalizeAmount(value: string): string | null {
  const normalized = value.replace(/,/g, "").trim();

  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(normalized)) {
    return null;
  }

  const amount = Number(normalized);

  if (!Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  return amount.toFixed(2);
}

/**
 * Parses Ethiopian local time (UTC+3) and returns a UTC Date.
 * Accepted formats:
 *   dd/mm/yyyy HH:mm:ss
 *   dd/mm/yy HH:mm
 */
function parseEthiopianDateTime(value: string): Date | null {
  const match = value.trim().match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/,
  );

  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  let year = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? "0");

  if (year < 100) {
    year += year >= 70 ? 1900 : 2000;
  }

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }

  // Validate the calendar date before applying the timezone offset.
  const calendarCheck = new Date(Date.UTC(year, month - 1, day));

  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day
  ) {
    return null;
  }

  return new Date(
    Date.UTC(
      year,
      month - 1,
      day,
      hour - ETHIOPIA_UTC_OFFSET_HOURS,
      minute,
      second,
    ),
  );
}

function getRecipientName(message: string): string | null {
  const match = message.match(
    /^Dear\s+(.+?)\s+You have received\b/i,
  );

  return match ? cleanText(match[1]) : null;
}

function parseTelebirr(message: string): ParsedSms | null {
  const match = message.match(
    /You have received\s+ETB\s+([\d,]+(?:\.\d{1,2})?)\s+from\s+(.+?)\s*\(([^)]+)\)\s+on\s+(\d{1,2}\/\d{1,2}\/\d{2,4}\s+\d{1,2}:\d{2}:\d{2})\.\s*Your transaction number is\s+([A-Za-z0-9-]+)/i,
  );

  if (!match) return null;

  const amount = normalizeAmount(match[1]);
  const transactionAt = parseEthiopianDateTime(match[4]);

  if (!amount || !transactionAt) return null;

  return {
    method: PaymentMethod.TELEBIRR,
    format: "TELEBIRR_RECEIVED",
    amount,
    providerTransactionId: match[5].trim(),
    senderName: cleanText(match[2]),
    senderPhone: cleanText(match[3]),
    senderAccount: null,
    receiverAccount: null,
    recipientName: getRecipientName(message),
    transactionAt,
    transactionAtSource: "SMS_MESSAGE",
    receiptToken: null,
  };
}

function parseCbeBirr(message: string): ParsedSms | null {
  const match = message.match(
    /you have received\s+([\d,]+(?:\.\d{1,2})?)\s*Br\.?\s+from\s+(.+?)\s*-\s*Account Number\s+([0-9]+)\s+on\s+(\d{1,2}\/\d{1,2}\/\d{2,4}\s+\d{1,2}:\d{2})\s+with\s+Txn ID\s+([A-Za-z0-9-]+)/i,
  );

  if (!match) return null;

  const amount = normalizeAmount(match[1]);
  const transactionAt = parseEthiopianDateTime(match[4]);

  if (!amount || !transactionAt) return null;

  return {
    method: PaymentMethod.CBE,
    format: "CBE_BIRR_RECEIVED",
    amount,
    providerTransactionId: match[5].trim(),
    senderName: cleanText(match[2]),
    senderPhone: null,
    senderAccount: match[3].trim(),
    receiverAccount: null,
    recipientName: getRecipientName(message),
    transactionAt,
    transactionAtSource: "SMS_MESSAGE",
    receiptToken: null,
  };
}

function parseCbeBank(
  message: string,
  bridgeReceivedAt: Date,
): ParsedSms | null {
  const match = message.match(
    /You have received\s+ETB\s+([\d,]+(?:\.\d{1,2})?)\s+from account\s+([0-9*]+)\s*\((.+?)\)\s+to your account\s+([0-9*]+)/i,
  );

  if (!match) return null;

  const amount = normalizeAmount(match[1]);

  if (!amount) return null;

  // This is a receipt token, not a provider transaction ID.
  const receiptMatch = message.match(
    /mbreciept\.cbe\.com\.et\/([A-Za-z0-9_-]+)/i,
  );
  const receiptToken = receiptMatch?.[1] ?? null;

  // CBE Bank's supplied SMS format does not include the transaction time
  // or a transaction ID. Use a stable message hash as the ingestion key.
  const messageHash = createHash("sha256")
    .update(cleanText(message).toLowerCase())
    .digest("hex");

  return {
    method: PaymentMethod.CBE,
    format: "CBE_BANK_RECEIVED",
    amount,
    providerTransactionId: `CBE-BANK-SMS-${messageHash}`,
    senderName: cleanText(match[3]),
    senderPhone: null,
    senderAccount: match[2].trim(),
    receiverAccount: match[4].trim(),
    recipientName: getRecipientName(message),
    transactionAt: bridgeReceivedAt,
    transactionAtSource: "BRIDGE_RECEIVED_AT",
    receiptToken,
  };
}

function parseIncomingSms(
  message: string,
  bridgeReceivedAt: Date,
): ParsedSms | null {
  // Explicitly reject outgoing transfers and debit notifications.
  if (
    /\byou have transferred\b|\byou have sent\b|\bdebit transaction\b|\bamount has been debited\b/i.test(
      message,
    )
  ) {
    return null;
  }

  return (
    parseTelebirr(message) ??
    parseCbeBirr(message) ??
    parseCbeBank(message, bridgeReceivedAt)
  );
}

function parseBridgeTimestamp(value: unknown): Date | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    // Accept Unix seconds or milliseconds.
    const milliseconds = value < 10_000_000_000 ? value * 1000 : value;
    const date = new Date(milliseconds);

    return Number.isNaN(date.getTime()) ? null : date;
  }

  if (typeof value === "string" && value.trim()) {
    const date = new Date(value);

    return Number.isNaN(date.getTime()) ? null : date;
  }

  return null;
}

function isValidWebhookSecret(
  suppliedSecret: string | null,
  expectedSecret: string,
): boolean {
  if (!suppliedSecret) return false;

  const supplied = Buffer.from(suppliedSecret, "utf8");
  const expected = Buffer.from(expectedSecret, "utf8");

  if (supplied.length !== expected.length) return false;

  return timingSafeEqual(supplied, expected);
}

function getAllowedSmsSenders(): Set<string> {
  return new Set(
    (process.env.SMS_ALLOWED_SENDERS ?? "")
      .split(",")
      .map((sender) => sender.trim().toLowerCase())
      .filter(Boolean),
  );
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

  if (!visibleSuffix || !configured) {
    return false;
  }

  return configured.endsWith(visibleSuffix);
}

export async function POST(request: NextRequest) {
  if (process.env.SMS_WEBHOOK_ENABLED !== "true") {
    return jsonError("SMS webhook is disabled.", 503);
  }

  const expectedSecret = process.env.SMS_WEBHOOK_SECRET;

  if (!expectedSecret || expectedSecret.length < 32) {
    console.error("SMS webhook secret is missing or too short.");
    return jsonError("SMS webhook is not configured.", 503);
  }

  const suppliedSecret = request.headers.get("x-webhook-secret");

  if (!isValidWebhookSecret(suppliedSecret, expectedSecret)) {
    return jsonError("Unauthorized webhook request.", 401);
  }

  const allowedSenders = getAllowedSmsSenders();

  if (allowedSenders.size === 0) {
    console.error("SMS_ALLOWED_SENDERS is not configured.");
    return jsonError("SMS sender allowlist is not configured.", 503);
  }

 const contentLength = Number(request.headers.get("content-length") ?? "0");

if (contentLength > MAX_BODY_BYTES) {
  return jsonError("Request body is too large.", 413);
}

let rawBody: string;

try {
  rawBody = await request.text();
} catch {
  return jsonError("Could not read request body.", 400);
}

if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
  return jsonError("Request body is too large.", 413);
}

let parsedBody: unknown;

try {
  parsedBody = JSON.parse(rawBody);
} catch {
  return jsonError("Request body must contain valid JSON.", 400);
}

if (
  !parsedBody ||
  typeof parsedBody !== "object" ||
  Array.isArray(parsedBody)
) {
  return jsonError("Request body must be a JSON object.", 400);
}

const payload = parsedBody as BridgePayload;

  if (
    typeof payload.sender !== "string" ||
    typeof payload.message !== "string" ||
    payload.sender.trim().length === 0 ||
    payload.message.trim().length === 0
  ) {
    return jsonError("sender and message are required.", 400);
  }

  const sender = cleanText(payload.sender);
  const message = cleanText(payload.message);

  if (message.length > MAX_MESSAGE_LENGTH) {
    return jsonError("SMS message is too long.", 413);
  }

  if (!allowedSenders.has(sender.toLowerCase())) {
    return jsonError("SMS sender is not allowed.", 403);
  }

  const bridgeReceivedAt = parseBridgeTimestamp(payload.timestamp);

  if (!bridgeReceivedAt) {
    return jsonError("A valid SMS timestamp is required.", 400);
  }

  const now = Date.now();

  if (bridgeReceivedAt.getTime() > now + 5 * 60 * 1000) {
    return jsonError("SMS timestamp is too far in the future.", 400);
  }

  if (bridgeReceivedAt.getTime() < now - 30 * 24 * 60 * 60 * 1000) {
    return jsonError("SMS timestamp is older than 30 days.", 400);
  }

  const parsed = parseIncomingSms(message, bridgeReceivedAt);
  

  if (!parsed) {
    return NextResponse.json(
      {
        success: true,
        accepted: false,
        status: "IGNORED",
        message:
          "SMS was not recognized as a supported incoming payment notification.",
      },
      { status: 200 },
    );
  }

  try {
    const paymentAccount = await prisma.paymentAccountConfig.findUnique({
  where: {
    method: parsed.method,
  },
});

if (parsed.transactionAt) {
  const transactionTime = parsed.transactionAt.getTime();
  const bridgeTime = bridgeReceivedAt.getTime();

  if (
    transactionTime > bridgeTime + 5 * 60 * 1000 ||
    transactionTime < bridgeTime - 30 * 24 * 60 * 60 * 1000
  ) {
    return jsonError(
      "The transaction date in the SMS is outside the accepted time range.",
      400,
    );
  }
}

if (!paymentAccount || !paymentAccount.isEnabled) {
  return NextResponse.json(
    {
      success: false,
      message: "This payment method is not currently enabled.",
    },
    { status: 400 },
  );
}
if (parsed.format === "CBE_BANK_RECEIVED") {
  if (
    !parsed.receiverAccount ||
    !maskedAccountMatches(
      parsed.receiverAccount,
      paymentAccount.accountNumber,
    )
  ) {
    return jsonError(
      "The receiving account in the SMS does not match the configured CBE account.",
      422,
    );
  }
}
    const incomingPayment = await prisma.incomingPayment.create({
      data: {
        method: parsed.method,
        providerTransactionId: parsed.providerTransactionId,
        senderPhone: parsed.senderPhone,
        senderName: parsed.senderName,
        receiverAccount: paymentAccount.accountNumber,
        amount: new Prisma.Decimal(parsed.amount),
        currency: "ETB",
        transactionAt: parsed.transactionAt ?? bridgeReceivedAt,
        status: IncomingPaymentStatus.UNMATCHED,
        rawPayload: {
          source: "ANDROID_SMS_BRIDGE",
          smsSender: sender,
          message,
          bridgeReceivedAt: bridgeReceivedAt.toISOString(),
          format: parsed.format,
          recipientName: parsed.recipientName,
          senderAccount: parsed.senderAccount,
          receiverAccount: parsed.receiverAccount,
          transactionAtSource: parsed.transactionAtSource,
          receiptToken: parsed.receiptToken,
        },
      },
    });
    const matching = await matchIncomingPayment(incomingPayment.id);

    return NextResponse.json(
  {
    success: true,
    accepted: true,
    status: matching.status,
    incomingPaymentId: incomingPayment.id,
    depositId: matching.depositId,
    approval: matching.approval,
    method: parsed.method,
    format: parsed.format,
    amount: parsed.amount,
    message:
      matching.approval === "APPROVED"
        ? "Payment matched and deposit automatically approved."
        : matching.status === "MATCHED"
          ? "Payment matched. Deposit is waiting for approval."
          : matching.status === "AMBIGUOUS"
            ? "Payment needs manual review."
            : "Incoming payment was recorded and is waiting for deposit matching.",
  },
  { status: 201 },
);

  } catch (error) {
    // Repeated SMS delivery must retry matching the existing record.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      try {
        const existingPayment = await prisma.incomingPayment.findUnique({
          where: {
            method_providerTransactionId: {
              method: parsed.method,
              providerTransactionId: parsed.providerTransactionId,
            },
          },
          select: {
            id: true,
          },
        });

        if (!existingPayment) {
          return jsonError(
            "Duplicate payment was detected, but its existing record could not be found.",
            409,
          );
        }

        const matching = await matchIncomingPayment(existingPayment.id);

        return NextResponse.json(
          {
            success: true,
            accepted: true,
            duplicate: true,
            status: matching.status,
            incomingPaymentId: existingPayment.id,
            depositId: matching.depositId,
            approval: matching.approval,
            method: parsed.method,
            format: parsed.format,
            amount: parsed.amount,
            message:
              matching.approval === "APPROVED"
                ? "Previously received payment was matched and the deposit was automatically approved."
                : matching.status === "MATCHED"
                  ? "Previously received payment is matched and waiting for approval."
                  : matching.status === "AMBIGUOUS"
                    ? "Previously received payment requires manual review."
                    : "Previously received payment is waiting for a matching deposit request.",
          },
          { status: 200 },
        );
      } catch (retryError) {
        console.error(
          "Duplicate incoming SMS matching retry failed.",
          retryError,
        );

        return jsonError(
          "Payment was already received, but matching could not be retried.",
          500,
        );
      }
    }

    console.error("Incoming SMS webhook failed.", error);

    return jsonError(
      "Could not record the incoming payment notification.",
      500,
    );
  }
}


