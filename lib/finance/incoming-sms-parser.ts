
import "server-only";

import { createHash } from "node:crypto";
import { PaymentMethod } from "@/generated/prisma/client";

export type IncomingSmsFormat =
  | "TELEBIRR_RECEIVED"
  | "CBE_BIRR_RECEIVED"
  | "CBE_BANK_RECEIVED";

export type ParsedIncomingSms = {
  method: PaymentMethod;
  format: IncomingSmsFormat;
  direction: "INCOMING";
  amount: string;
  currency: "ETB";
  providerTransactionId: string;
  referenceType: "TRANSACTION_ID" | "RECEIPT_TOKEN";
  transactionAt: Date | null;
  transactionAtSource: "SMS_MESSAGE" | "BRIDGE_RECEIVED_AT";
  senderName: string | null;
  senderPhone: string | null;
  senderAccount: string | null;
  receiverAccountMasked: string | null;
  recipientName: string | null;
  receiptToken: string | null;
};

const ETHIOPIA_UTC_OFFSET_HOURS = 3;
const MAX_MESSAGE_LENGTH = 5_000;

function cleanText(value: string | null | undefined): string | null {
  if (!value) return null;

  return value.replace(/\s+/g, " ").trim() || null;
}

function normalizeMessage(message: string): string {
  return message
    .replace(/\u00a0/g, " ")
    .replace(/\r/g, "")
    .trim();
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
 *
 * Supported formats:
 * dd/mm/yyyy HH:mm:ss
 * dd/mm/yy HH:mm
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
    !Number.isInteger(day) ||
    !Number.isInteger(month) ||
    !Number.isInteger(year) ||
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    !Number.isInteger(second) ||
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


function extractTelebirr(
  message: string,
): ParsedIncomingSms | null {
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
    direction: "INCOMING",
    amount,
    currency: "ETB",
    providerTransactionId: match[5].trim().toUpperCase(),
    referenceType: "TRANSACTION_ID",
    transactionAt,
    transactionAtSource: "SMS_MESSAGE",
    senderName: cleanText(match[2]),
    senderPhone: cleanText(match[3]),
    senderAccount: null,
    receiverAccountMasked: null,
    recipientName: getRecipientName(message),
    receiptToken: null,
  };
}


function extractCbeBirr(
  message: string,
): ParsedIncomingSms | null {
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
    direction: "INCOMING",
    amount,
    currency: "ETB",
    providerTransactionId: match[5].trim().toUpperCase(),
    referenceType: "TRANSACTION_ID",
    transactionAt,
    transactionAtSource: "SMS_MESSAGE",
    senderName: cleanText(match[2]),
    senderPhone: null,
    senderAccount: match[3].trim(),
    receiverAccountMasked: null,
    recipientName: getRecipientName(message),
    receiptToken: null,
  };
}

function extractCbeBank(
  message: string,
): ParsedIncomingSms | null {
  const match = message.match(
    /You have received\s+ETB\s+([\d,]+(?:\.\d{1,2})?)\s+from account\s+([0-9*]+)\s*\*\((.+?)\)\s+to your account\s+([0-9*]+)/i,
  );

  if (!match) return null;

  const amount = normalizeAmount(match[1]);

  if (!amount) return null;

  // This is a receipt token, not a genuine bank transaction ID.
  const receiptMatch = message.match(
    /mbreciept\.cbe\.com\.et\/([A-Za-z0-9_-]+)/i,
  );

  const receiptToken = receiptMatch?.[1] ?? null;

  if (!receiptToken) return null;

  /*
   * IMPORTANT:
   * This must remain identical to the existing incoming-SMS webhook.
   * The bridge and player parser must generate the same reference
   * for the same SMS message.
   */
  const messageHash = createHash("sha256")
    .update(
      (cleanText(message) ?? "").toLowerCase(),
    )
    .digest("hex");

  return {
    method: PaymentMethod.CBE,
    format: "CBE_BANK_RECEIVED",
    direction: "INCOMING",
    amount,
    currency: "ETB",
    providerTransactionId: `CBE-BANK-SMS-${messageHash}`,
    referenceType: "RECEIPT_TOKEN",
    transactionAt: null,
    transactionAtSource: "BRIDGE_RECEIVED_AT",
    senderName: cleanText(match[3]),
    senderPhone: null,
    senderAccount: match[2].trim(),
    receiverAccountMasked: match[4].trim(),
    recipientName: getRecipientName(message),
    receiptToken,
  };
}

/**
 * Parse a player-submitted SMS.
 *
 * CBE Bank messages have no transaction timestamp, so transactionAt
 * remains null. The trusted webhook supplies bridgeReceivedAt when
 * storing its IncomingPayment record.
 */
export function parseIncomingPaymentSms(input: {
  method: PaymentMethod;
  message: string;
}): ParsedIncomingSms {
  if (
    !input ||
    typeof input.message !== "string" ||
    !input.message.trim()
  ) {
    throw new Error("SMS message is required.");
  }

  const message = normalizeMessage(input.message);

  if (message.length > MAX_MESSAGE_LENGTH) {
    throw new Error("SMS message is too long.");
  }

  // Never accept outgoing transfers or debit notifications.
  if (
    /\byou have transferred\b|\byou have sent\b|\bdebit transaction\b|\bamount has been debited\b/i.test(
      message,
    )
  ) {
    throw new Error(
      "This appears to be an outgoing payment SMS. Please submit an incoming payment notification.",
    );
  }

  let parsed: ParsedIncomingSms | null = null;

  if (input.method === PaymentMethod.TELEBIRR) {
    parsed = extractTelebirr(message);
  } else if (input.method === PaymentMethod.CBE) {
    parsed =
      extractCbeBirr(message) ??
      extractCbeBank(message);
  }

  if (!parsed) {
    throw new Error(
      "We could not recognize this as a supported incoming payment SMS. Check the message and selected payment method.",
    );
  }

  return parsed;
}
