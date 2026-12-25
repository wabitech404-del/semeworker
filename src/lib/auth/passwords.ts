import "server-only";
import argon2 from "argon2";

export function validateAdminPassword(password: string) {
  if (typeof password !== "string" || password.length < 12 || password.length > 128) {
    throw new Error("Password must be 12–128 characters.");
  }
}

export async function hashAdminPassword(password: string) {
  validateAdminPassword(password);
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyAdminPassword(hash: string, password: string) {
  if (
    typeof hash !== "string" ||
    typeof password !== "string" ||
    password.length < 1 ||
    password.length > 128
  ) {
    return false;
  }

  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}