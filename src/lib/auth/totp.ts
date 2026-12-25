
import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";
import { authenticator } from "otplib";

const ISSUER = "TENKIR BINGO";

authenticator.options = {
  window: 1,
  step: 30,
  digits: 6,
};

function key(): Buffer {
  const value = process.env.TOTP_ENCRYPTION_KEY ?? "";

  if (!/^[a-f0-9]{64}$/i.test(value)) {
    throw new Error("TOTP_ENCRYPTION_KEY must be 64 hex characters.");
  }

  return Buffer.from(value, "hex");
}

/**
 * Generate a new secret for an authenticator app.
 */
export function generateTotpSecret(): string {
  return authenticator.generateSecret();
}

/**
 * Generate the provisioning URI used by authenticator apps.
 * Display this as a QR code during enrollment.
 */
export function generateTotpUri(email: string, secret: string): string {
  return authenticator.keyuri(email, ISSUER, secret);
}

/**
 * Encrypt the secret before storing it in the database.
 */
export function encryptTotpSecret(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);

  const ciphertext = Buffer.concat([
    cipher.update(secret, "utf8"),
    cipher.final(),
  ]);

  return [
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

/**
 * Decrypt a stored TOTP secret.
 */
export function decryptTotpSecret(value: string): string {
  const parts = value.split(".");

  if (parts.length !== 3 || parts.some((part) => !part)) {
    throw new Error("Invalid encrypted TOTP secret.");
  }

  const [iv, tag, data] = parts;

  const decipher = createDecipheriv(
    "aes-256-gcm",
    key(),
    Buffer.from(iv, "base64url"),
  );

  decipher.setAuthTag(Buffer.from(tag, "base64url"));

  return Buffer.concat([
    decipher.update(Buffer.from(data, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

/**
 * Verify a six-digit authenticator code.
 */
export function verifyTotpCode(secret: string, code: string): boolean {
  if (!/^\d{6}$/.test(code)) {
    return false;
  }

  try {
    return authenticator.verify({
      token: code,
      secret,
    });
  } catch {
    return false;
  }
}
