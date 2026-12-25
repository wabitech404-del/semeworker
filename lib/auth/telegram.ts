import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { TelegramWebAppUser } from "@/types/auth";

export function verifyTelegramInitData(initData: string): TelegramWebAppUser {
  if (!initData || initData.length > 16_384) {
    throw new Error("Invalid Telegram authentication data.");
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) throw new Error("TELEGRAM_BOT_TOKEN is not configured.");

  const params = new URLSearchParams(initData);
  const receivedHash = params.get("hash");
  if (!receivedHash || !/^[a-f0-9]{64}$/i.test(receivedHash)) {
    throw new Error("Telegram hash is missing or invalid.");
  }

  const dataCheckString = [...params.entries()]
    .filter(([key]) => key !== "hash")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
  const expectedHash = createHmac("sha256", secretKey)
    .update(dataCheckString)
    .digest();

  const received = Buffer.from(receivedHash, "hex");
  if (
    received.length !== expectedHash.length ||
    !timingSafeEqual(received, expectedHash)
  ) {
    throw new Error("Telegram data signature is invalid.");
  }

  const authDate = Number(params.get("auth_date"));
  const maxAge = Number(process.env.TELEGRAM_AUTH_MAX_AGE_SECONDS ?? 300);
  const now = Math.floor(Date.now() / 1000);

  if (
    !Number.isInteger(authDate) ||
    !Number.isFinite(maxAge) ||
    maxAge < 30 ||
    maxAge > 3600 ||
    authDate > now + 30 ||
    now - authDate > maxAge
  ) {
    throw new Error("Telegram authentication data expired.");
  }

  const rawUser = params.get("user");
  if (!rawUser) throw new Error("Telegram user is missing.");

  const user = JSON.parse(rawUser) as TelegramWebAppUser;
  if (
    !user ||
    !Number.isSafeInteger(user.id) ||
    user.id <= 0 ||
    typeof user.first_name !== "string" ||
    !user.first_name.trim() ||
    user.first_name.length > 100
  ) {
    throw new Error("Telegram user identity is invalid.");
  }

  return user;
}