import "server-only";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { ADMIN_COOKIE, PLAYER_COOKIE, setAuthCookie, clearAuthCookie } from "./cookies";
import { createSessionToken, hashSessionToken } from "./crypto";

function ttl(name: string, fallback: number): number {
  const n = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(n) || n < 300 || n > 2_592_000) {
    throw new Error(`${name} is outside the allowed range.`);
  }
  return n;
}

export async function createPlayerSession(userId: string) {
  const token = createSessionToken();
  const seconds = ttl("PLAYER_SESSION_TTL_SECONDS", 2_592_000);
  await prisma.playerSession.create({
    data: {
      userId,
      tokenHash: hashSessionToken(token, "PLAYER_SESSION_PEPPER"),
      expiresAt: new Date(Date.now() + seconds * 1000),
    },
  });
  await setAuthCookie(PLAYER_COOKIE, token, seconds);
}

export async function createAdminSession(adminId: string) {
  const token = createSessionToken();
  const seconds = ttl("ADMIN_SESSION_TTL_SECONDS", 28_800);
  await prisma.adminSession.create({
    data: {
      adminId,
      tokenHash: hashSessionToken(token, "ADMIN_SESSION_PEPPER"),
      expiresAt: new Date(Date.now() + seconds * 1000),
    },
  });
  await setAuthCookie(ADMIN_COOKIE, token, seconds);
}

export async function getCurrentPlayer() {
  const token = (await cookies()).get(PLAYER_COOKIE)?.value;
  if (!token) return null;

  const session = await prisma.playerSession.findUnique({
    where: { tokenHash: hashSessionToken(token, "PLAYER_SESSION_PEPPER") },
    include: { user: true },
  });

  if (
    !session ||
    session.revokedAt ||
    session.expiresAt <= new Date() ||
    !["ACTIVE", "RESTRICTED"].includes(session.user.status)
  ) {
    return null;
  }

  return {
    id: session.user.id,
    telegramUserId: session.user.telegramUserId,
    status: session.user.status,
  };
}

export async function getCurrentAdmin() {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!token) return null;

  const session = await prisma.adminSession.findUnique({
    where: { tokenHash: hashSessionToken(token, "ADMIN_SESSION_PEPPER") },
    include: { admin: true },
  });

  if (
    !session ||
    session.revokedAt ||
    session.expiresAt <= new Date() ||
    !session.admin.isActive
  ) {
    return null;
  }

  return {
    id: session.admin.id,
    email: session.admin.email,
    role: session.admin.role,
    isActive: session.admin.isActive,
  };
}

export async function logoutPlayer() {
  const token = (await cookies()).get(PLAYER_COOKIE)?.value;
  if (token) {
    await prisma.playerSession.updateMany({
      where: {
        tokenHash: hashSessionToken(token, "PLAYER_SESSION_PEPPER"),
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
  }
  await clearAuthCookie(PLAYER_COOKIE);
}

export async function logoutAdmin() {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (token) {
    await prisma.adminSession.updateMany({
      where: {
        tokenHash: hashSessionToken(token, "ADMIN_SESSION_PEPPER"),
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
  }
  await clearAuthCookie(ADMIN_COOKIE);
}

/* =========================================================
   SLIDING SESSION
   Refreshes the player's session on every authenticated call so
   the cookie never silently expires mid-session (the "authenticate
   again" bug after navigating between pages).

   Cheap: at most one UPDATE + cookie write per half-TTL
   (≈ once every 15 days for a 30-day session).
========================================================= */

const SLIDE_THRESHOLD_RATIO = 0.5;

export async function slidePlayerSession(): Promise<void> {
  const token = (await cookies()).get(PLAYER_COOKIE)?.value;
  if (!token) return;

  const tokenHash = hashSessionToken(token, "PLAYER_SESSION_PEPPER");
  const seconds = ttl("PLAYER_SESSION_TTL_SECONDS", 2_592_000);
  const now = Date.now();
  const thresholdMs = seconds * 1000 * SLIDE_THRESHOLD_RATIO;

  const session = await prisma.playerSession.findUnique({
    where: { tokenHash },
    select: { expiresAt: true, revokedAt: true },
  });

  if (!session || session.revokedAt) return;
  if (session.expiresAt.getTime() <= now) return;
  if (session.expiresAt.getTime() - now > thresholdMs) return;

  await prisma.playerSession.update({
    where: { tokenHash },
    data: { expiresAt: new Date(now + seconds * 1000) },
  });

  // Re-issue the cookie — this updates the browser-side expiry so the
  // cookie doesn't die from the browser's perspective either.
  await setAuthCookie(PLAYER_COOKIE, token, seconds);
}