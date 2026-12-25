import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

function secret(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not configured.`);
  return value;
}

export function createSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string, pepperName: string): string {
  return createHmac("sha256", secret(pepperName)).update(token).digest("hex");
}

export function safeEqualText(aText: string, bText: string): boolean {
  const a = Buffer.from(aText);
  const b = Buffer.from(bText);
  return a.length === b.length && timingSafeEqual(a, b);
}