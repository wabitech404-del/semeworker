
import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export const SYSTEM_PLAYER_CONFIG_ID = "global";

export type SystemPlayerConfigInput = {
  minPlayersPerRound: number;
  maxPlayersPerRound: number;
  minCardsPerPlayer: number;
  maxCardsPerPlayer: number;
  minRealPlayersThreshold: number;
  joinCheckDelayPercent: number;
};

function assertValidConfig(input: SystemPlayerConfigInput) {
  const {
    minPlayersPerRound: mnP,
    maxPlayersPerRound: mxP,
    minCardsPerPlayer: mnC,
    maxCardsPerPlayer: mxC,
    minRealPlayersThreshold: th,
    joinCheckDelayPercent: pct,
  } = input;

  if (!Number.isInteger(mnP) || mnP < 0)
    throw new Error("minPlayersPerRound must be a non-negative integer.");

  if (!Number.isInteger(mxP) || mxP < mnP)
    throw new Error("maxPlayersPerRound must be an integer >= minPlayersPerRound.");

  if (!Number.isInteger(mnC) || mnC < 1)
    throw new Error("minCardsPerPlayer must be at least 1.");

  if (!Number.isInteger(mxC) || mxC < mnC)
    throw new Error("maxCardsPerPlayer must be >= minCardsPerPlayer.");

  if (!Number.isInteger(th) || th < 0)
    throw new Error("minRealPlayersThreshold must be a non-negative integer.");

  if (!Number.isInteger(pct) || pct < 0 || pct > 100)
    throw new Error("joinCheckDelayPercent must be 0-100.");
}

export async function getSystemPlayerConfig() {
  return prisma.systemPlayerConfig.upsert({
    where: { id: SYSTEM_PLAYER_CONFIG_ID },
    update: {},
    create: { id: SYSTEM_PLAYER_CONFIG_ID },
  });
}

export async function updateSystemPlayerConfig(
  input: SystemPlayerConfigInput & {
    adminId: string;
    ipAddress: string | null;
  },
) {
  assertValidConfig(input);

  return prisma.$transaction(async (tx) => {
    const previous = await tx.systemPlayerConfig.findUnique({
      where: { id: SYSTEM_PLAYER_CONFIG_ID },
    });

    const updated = await tx.systemPlayerConfig.upsert({
      where: { id: SYSTEM_PLAYER_CONFIG_ID },
      update: {
        minPlayersPerRound: input.minPlayersPerRound,
        maxPlayersPerRound: input.maxPlayersPerRound,
        minCardsPerPlayer: input.minCardsPerPlayer,
        maxCardsPerPlayer: input.maxCardsPerPlayer,
        minRealPlayersThreshold: input.minRealPlayersThreshold,
        joinCheckDelayPercent: input.joinCheckDelayPercent,
        updatedByAdminId: input.adminId,
      },
      create: {
        id: SYSTEM_PLAYER_CONFIG_ID,
        minPlayersPerRound: input.minPlayersPerRound,
        maxPlayersPerRound: input.maxPlayersPerRound,
        minCardsPerPlayer: input.minCardsPerPlayer,
        maxCardsPerPlayer: input.maxCardsPerPlayer,
        minRealPlayersThreshold: input.minRealPlayersThreshold,
        joinCheckDelayPercent: input.joinCheckDelayPercent,
        updatedByAdminId: input.adminId,
      },
    });

    await tx.auditLog.create({
      data: {
        adminId: input.adminId,
        action: "SYSTEM_PLAYER_CONFIG_UPDATED",
        entityType: "SYSTEM_PLAYER_CONFIG",
        entityId: SYSTEM_PLAYER_CONFIG_ID,
        severity: "WARNING",
        ipAddress: input.ipAddress,
        details: {
          previous: previous
            ? {
                minPlayersPerRound: previous.minPlayersPerRound,
                maxPlayersPerRound: previous.maxPlayersPerRound,
                minCardsPerPlayer: previous.minCardsPerPlayer,
                maxCardsPerPlayer: previous.maxCardsPerPlayer,
                minRealPlayersThreshold: previous.minRealPlayersThreshold,
                joinCheckDelayPercent: previous.joinCheckDelayPercent,
              }
            : null,
          current: input,
          changedByAdminId: input.adminId,
        },
      },
    });

    return updated;
  });
}

// Enable or disable system players globally.
export async function toggleSystemPlayersEnabled(input: {
  isEnabled: boolean;
  adminId: string;
  ipAddress: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const previous = await tx.systemPlayerConfig.findUnique({
      where: { id: SYSTEM_PLAYER_CONFIG_ID },
    });

    // No change: return existing configuration without creating an audit log.
    if (previous?.isEnabled === input.isEnabled) {
      return previous;
    }

    const updated = await tx.systemPlayerConfig.upsert({
      where: { id: SYSTEM_PLAYER_CONFIG_ID },
      update: {
        isEnabled: input.isEnabled,
        updatedByAdminId: input.adminId,
      },
      create: {
        id: SYSTEM_PLAYER_CONFIG_ID,
        isEnabled: input.isEnabled,
        updatedByAdminId: input.adminId,
      },
    });

    await tx.auditLog.create({
      data: {
        adminId: input.adminId,
        action: input.isEnabled
          ? "SYSTEM_PLAYERS_ENABLED"
          : "SYSTEM_PLAYERS_DISABLED",
        entityType: "SYSTEM_PLAYER_CONFIG",
        entityId: SYSTEM_PLAYER_CONFIG_ID,
        severity: "WARNING",
        ipAddress: input.ipAddress,
        details: {
          previousEnabled: previous?.isEnabled ?? true,
          newEnabled: input.isEnabled,
          changedByAdminId: input.adminId,
        },
      },
    });

    return updated;
  });
}
