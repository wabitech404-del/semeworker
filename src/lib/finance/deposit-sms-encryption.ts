
import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const VERSION = "v1";

function getEncryptionKey(): Buffer {
  const value = process.env.DEPOSIT_SMS_ENCRYPTION_KEY;

  if (!value) {
    throw new Error("DEPOSIT_SMS_ENCRYPTION_KEY is not configured.");
  }

  const key = Buffer.from(value, "base64");

  if (key.length !== 32) {
    throw new Error(
      "DEPOSIT_SMS_ENCRYPTION_KEY must decode to exactly 32 bytes.",
    );
  }

  return key;
}

export function encryptDepositSms(plainText: string): string {
  if (!plainText.trim()) {
    throw new Error("Cannot encrypt an empty SMS message.");
  }

  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, getEncryptionKey(), iv);

  const encrypted = Buffer.concat([
    cipher.update(plainText, "utf8"),
    cipher.final(),
  ]);

  return [
    VERSION,
    iv.toString("base64"),
    cipher.getAuthTag().toString("base64"),
    encrypted.toString("base64"),
  ].join(":");
}

export function decryptDepositSms(encryptedText: string): string {
  const [version, ivValue, tagValue, dataValue, ...extra] =
    encryptedText.split(":");

  if (
    version !== VERSION ||
    !ivValue ||
    !tagValue ||
    !dataValue ||
    extra.length > 0
  ) {
    throw new Error("Invalid encrypted deposit SMS format.");
  }

  const iv = Buffer.from(ivValue, "base64");
  const authTag = Buffer.from(tagValue, "base64");
  const encrypted = Buffer.from(dataValue, "base64");

  if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH) {
    throw new Error("Invalid encrypted deposit SMS data.");
  }

  const decipher = createDecipheriv(ALGORITHM, getEncryptionKey(), iv);
  decipher.setAuthTag(authTag);

  return Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]).toString("utf8");
}
