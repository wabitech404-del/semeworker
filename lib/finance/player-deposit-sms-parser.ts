// lib/finance/player-deposit-sms-parser.ts
import "server-only";

import { PaymentMethod } from "@/generated/prisma/client";

export type ParsedPlayerDepositSms = {
  method: PaymentMethod;
  /** Normalized transaction reference (uppercase). */
  transactionRef: string;
  /** Amount if we could extract it from the SMS; null if user only gave an ID. */
  amount: string | null;
  /** True when the ref is a real provider transaction ID we can auto-match. */
  automaticMatchEligible: boolean;
  /** True when we could not extract a trustworthy ref → route to manual review. */
  manualReview: boolean;
  /** Where the ref came from, for logging/telemetry. */
  source: "TRANSACTION_ID" | "SMS_LATIN_LABEL" | "SMS_URL_TOKEN" | "SMS_HASH_FALLBACK";
};

// ─────────────────────────────────────────────────────────────
// Transaction ID: the only language-invariant signal.
// Telebirr: DLN62EH634, FT26..., etc. (6–20 uppercase alnum)
// CBE Birr / CBE Bank: FT26..., TB..., etc.
// ─────────────────────────────────────────────────────────────
const TX_ID_RE = /^[A-Z0-9]{6,20}$/;

export function isValidTransactionId(value: string): boolean {
  return TX_ID_RE.test(value.trim().toUpperCase());
}

// ─────────────────────────────────────────────────────────────
// Label patterns that precede a transaction ID.
// We only need the *label* to be recognizable — the ID itself
// is Latin. Add a label here whenever you discover a new locale.
// ─────────────────────────────────────────────────────────────
const TX_LABEL_PATTERNS: RegExp[] = [
  // English
  /transaction\s*(?:number|no|id|ref(?:erence)?)\s*(?:is|:|-)?\s*([A-Z0-9]{6,20})/i,
  /txn\s*id\s*[:\-]?\s*([A-Z0-9]{6,20})/i,
  /ref(?:erence)?\s*(?:no|number|id)?\s*[:\-]?\s*([A-Z0-9]{6,20})/i,
  // Amharic — "your transaction reference number is X"
  /የሂሳብ\s*እንቅስቃሴ\s*ቁጥር(?:ዎ)?\s*(?:ነዉ|ነው|:)?\s*([A-Z0-9]{6,20})/i,
  /የግብይት\s*(?:ቁጥር|መለያ)(?:ዎ)?\s*(?:ነዉ|ነው|:)?\s*([A-Z0-9]{6,20})/i,
  /የክፍያ\s*ማጣቀሻ(?:ዎ)?\s*(?:ነዉ|ነው|:)?\s*([A-Z0-9]{6,20})/i,
];

// Receipt URL token — Telebirr puts the ID in the URL path or ?TID=.
const RECEIPT_URL_RE = /(https?:\/\/\S+)/i;

// Amount: number followed by a currency token in any supported language.
const AMOUNT_RE =
  /([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)\s*(?:ETB|ብር|Br\.?|Birr)/i;

function normalize(message: string): string {
  return message.replace(/\r\n/g, "\n").trim();
}

function extractAmount(text: string): string | null {
  const m = text.match(AMOUNT_RE);
  if (!m?.[1]) return null;
  const n = Number(m[1].replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? n.toFixed(2) : null;
}

function extractRefFromSms(text: string): { ref: string; source: ParsedPlayerDepositSms["source"] } | null {
  // 1) Try labeled patterns first — most reliable.
  for (const re of TX_LABEL_PATTERNS) {
    const m = text.match(re);
    if (m?.[1] && TX_ID_RE.test(m[1].toUpperCase())) {
      return { ref: m[1].toUpperCase(), source: "SMS_LATIN_LABEL" };
    }
  }

  // 2) Try receipt URL token.
  const urlMatch = text.match(RECEIPT_URL_RE);
  if (urlMatch?.[1]) {
    try {
      const url = new URL(urlMatch[1].replace(/[),.]+$/, ""));
      const tid = url.searchParams.get("TID");
      if (tid && TX_ID_RE.test(tid.toUpperCase())) {
        return { ref: tid.toUpperCase(), source: "SMS_URL_TOKEN" };
      }
      const pathToken = url.pathname.split("/").filter(Boolean).pop();
      if (pathToken && TX_ID_RE.test(pathToken.toUpperCase())) {
        return { ref: pathToken.toUpperCase(), source: "SMS_URL_TOKEN" };
      }
    } catch {
      // ignore malformed URL
    }
  }

  return null;
}

// ─────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────
export function parsePlayerDepositSms(input: {
  method: PaymentMethod;
  /** Either a bare transaction ID or the full SMS text. */
  input: string;
}): ParsedPlayerDepositSms {
  const raw = normalize(input.input);

  if (raw.length < 6 || raw.length > 5_000) {
    throw new Error("Please provide the transaction ID or the complete SMS.");
  }

  // Reject incoming (received) messages — they are not proof of a transfer.
  if (/\byou have received\b/i.test(raw) || /\byou received\b/i.test(raw)) {
    throw new Error(
      "Please submit the confirmation SMS sent to you after making your transfer.",
    );
  }

  // ── Path A: the user pasted only a transaction ID ──────────
  const trimmed = raw.trim().toUpperCase();
  if (TX_ID_RE.test(trimmed) && !/\s/.test(trimmed)) {
    return {
      method: input.method,
      transactionRef: trimmed,
      amount: null, // user didn't give amount; route will trust bridge
      automaticMatchEligible: true,
      manualReview: false,
      source: "TRANSACTION_ID",
    };
  }

  // ── Path B: full SMS ───────────────────────────────────────
  const ref = extractRefFromSms(raw);
  const amount = extractAmount(raw);

  if (ref) {
    return {
      method: input.method,
      transactionRef: ref.ref,
      amount,
      // Only auto-match when we have a real provider ref (not a hash).
      automaticMatchEligible: true,
      manualReview: false,
      source: ref.source,
    };
  }

  // ── Path C: we can't extract a ref → manual review ─────────
  // Do NOT throw. The route will create the deposit as PENDING
  // and flag it for Finance Admin. This is the whole point:
  // an unrecognized *language* should never block a real payment.
  return {
    method: input.method,
    transactionRef: "", // filled by route with a hash fallback
    amount,
    automaticMatchEligible: false,
    manualReview: true,
    source: "SMS_HASH_FALLBACK",
  };
}