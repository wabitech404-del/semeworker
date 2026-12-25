
import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/admin";

export const runtime = "nodejs";

const VALID_PATTERNS = [
  "HORIZONTAL_LINE",
  "VERTICAL_LINE",
  "DIAGONAL",
  "FOUR_CORNERS",
] as const;

type PrizePattern = (typeof VALID_PATTERNS)[number];

type RankInput = {
  id?: string;
  name: string;
  rankOrder: number;
  allocationPct: string | number;
  status: "ACTIVE" | "INACTIVE";
  patterns: PrizePattern[];
};

function parseRankInput(value: unknown): RankInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const item = value as Record<string, unknown>;

  const id =
    typeof item.id === "string" && item.id.trim()
      ? item.id.trim()
      : undefined;

  const name =
    typeof item.name === "string" ? item.name.trim() : "";

  const rankOrder = item.rankOrder;

  const allocationPct = item.allocationPct;

  const status = item.status;

  const patterns = item.patterns;

  if (
    name.length < 1 ||
    name.length > 80 ||
    !Number.isSafeInteger(rankOrder) ||
    (rankOrder as number) < 1 ||
    (rankOrder as number) > 100 ||
    (status !== "ACTIVE" && status !== "INACTIVE") ||
    (typeof allocationPct !== "string" &&
      typeof allocationPct !== "number") ||
    !Array.isArray(patterns)
  ) {
    return null;
  }

  const allocationText = String(allocationPct).trim();

  if (!/^\d{1,3}(\.\d{1,2})?$/.test(allocationText)) {
    return null;
  }

  const allocationNumber = Number(allocationText);

  if (
    !Number.isFinite(allocationNumber) ||
    allocationNumber < 0 ||
    allocationNumber > 100
  ) {
    return null;
  }

  const parsedPatterns: PrizePattern[] = [];

  for (const pattern of patterns) {
    if (
      typeof pattern !== "string" ||
      !VALID_PATTERNS.includes(pattern as PrizePattern) ||
      parsedPatterns.includes(pattern as PrizePattern)
    ) {
      return null;
    }

    parsedPatterns.push(pattern as PrizePattern);
  }

  return {
    id,
    name,
    rankOrder: rankOrder as number,
    allocationPct: allocationText,
    status,
    patterns: parsedPatterns,
  };
}

function allocationToBasisPoints(value: string): number {
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export async function GET() {
  const auth = await requireAdmin(["OWNER"]);

  if (!auth.ok) return auth.response;

  try {
    const ranks = await prisma.prizeRank.findMany({
      orderBy: [{ rankOrder: "asc" }, { name: "asc" }],
      include: {
        patterns: {
          select: {
            pattern: true,
          },
          orderBy: {
            pattern: "asc",
          },
        },
      },
    });

    return NextResponse.json({
      ranks: ranks.map((rank) => ({
        id: rank.id,
        name: rank.name,
        rankOrder: rank.rankOrder,
        allocationPct: rank.allocationPct.toFixed(2),
        status: rank.status,
        patterns: rank.patterns.map((item) => item.pattern),
      })),
    });
  } catch (error) {
    console.error("GET_ADMIN_PRIZES_ERROR:", error);

    return NextResponse.json(
      { error: "Unable to load prize configuration." },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  const auth = await requireAdmin(["OWNER"]);

  if (!auth.ok) return auth.response;

  try {
    const body: unknown = await request.json();

    if (
      !body ||
      typeof body !== "object" ||
      !Array.isArray((body as Record<string, unknown>).ranks)
    ) {
      return NextResponse.json(
        { error: "Invalid prize configuration." },
        { status: 400 },
      );
    }

    const rawRanks = (body as { ranks: unknown[] }).ranks;

    if (rawRanks.length < 1 || rawRanks.length > 20) {
      return NextResponse.json(
        { error: "Configure between 1 and 20 prize ranks." },
        { status: 400 },
      );
    }

    const ranks = rawRanks.map(parseRankInput);

    if (ranks.some((rank) => rank === null)) {
      return NextResponse.json(
        { error: "One or more prize ranks contain invalid values." },
        { status: 400 },
      );
    }

    const validRanks = ranks as RankInput[];

    const ids = validRanks
      .map((rank) => rank.id)
      .filter((id): id is string => Boolean(id));

    if (new Set(ids).size !== ids.length) {
      return NextResponse.json(
        { error: "A prize rank was submitted more than once." },
        { status: 400 },
      );
    }

    const activeRanks = validRanks.filter(
      (rank) => rank.status === "ACTIVE",
    );

    if (activeRanks.length === 0) {
      return NextResponse.json(
        { error: "At least one prize rank must be active." },
        { status: 400 },
      );
    }

    const activeNames = activeRanks.map((rank) =>
      rank.name.toLocaleLowerCase(),
    );

    if (new Set(activeNames).size !== activeNames.length) {
      return NextResponse.json(
        { error: "Active prize rank names must be unique." },
        { status: 400 },
      );
    }

    const activeOrders = activeRanks.map((rank) => rank.rankOrder);

    if (new Set(activeOrders).size !== activeOrders.length) {
      return NextResponse.json(
        { error: "Active prize rank orders must be unique." },
        { status: 400 },
      );
    }

    for (const rank of activeRanks) {
      if (rank.patterns.length === 0) {
        return NextResponse.json(
          { error: `${rank.name} must have at least one winning pattern.` },
          { status: 400 },
        );
      }

      if (allocationToBasisPoints(String(rank.allocationPct)) <= 0) {
        return NextResponse.json(
          { error: `${rank.name} must have an allocation greater than zero.` },
          { status: 400 },
        );
      }
    }

    const totalBasisPoints = activeRanks.reduce(
      (total, rank) =>
        total + allocationToBasisPoints(String(rank.allocationPct)),
      0,
    );

    if (totalBasisPoints !== 10000) {
      return NextResponse.json(
        {
          error: `Active prize allocations must total 100%. Current total: ${(totalBasisPoints / 100).toFixed(2)}%.`,
        },
        { status: 400 },
      );
    }

    await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`
          SELECT pg_advisory_xact_lock(
            hashtext('tenkir-bingo-prize-config')::bigint
          )
        `;

        const existingRanks = await tx.prizeRank.findMany({
          select: { id: true },
        });

        const existingIds = new Set(
          existingRanks.map((rank) => rank.id),
        );

        for (const rank of validRanks) {
          if (rank.id && !existingIds.has(rank.id)) {
            throw new Error("PRIZE_RANK_NOT_FOUND");
          }
        }

        for (const rank of validRanks) {
          const data = {
            name: rank.name,
            rankOrder: rank.rankOrder,
            allocationPct: new Prisma.Decimal(
              String(rank.allocationPct),
            ),
            status: rank.status,
          };

          let rankId: string;

          if (rank.id) {
            const updated = await tx.prizeRank.update({
              where: { id: rank.id },
              data,
              select: { id: true },
            });

            rankId = updated.id;

            await tx.prizeRankPattern.deleteMany({
              where: { prizeRankId: rankId },
            });
          } else {
            const created = await tx.prizeRank.create({
              data,
              select: { id: true },
            });

            rankId = created.id;
          }

          if (rank.patterns.length > 0) {
            await tx.prizeRankPattern.createMany({
              data: rank.patterns.map((pattern) => ({
                prizeRankId: rankId,
                pattern,
              })),
            });
          }
        }

        // Keep historical rank records. Ranks removed from this
        // configuration are deactivated instead of deleted.
        if (ids.length > 0) {
          await tx.prizeRank.updateMany({
            where: {
              id: { notIn: ids },
              status: "ACTIVE",
            },
            data: { status: "INACTIVE" },
          });
        } else {
          await tx.prizeRank.updateMany({
            where: { status: "ACTIVE" },
            data: { status: "INACTIVE" },
          });
        }
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 5000,
        timeout: 20000,
      },
    );

    const savedRanks = await prisma.prizeRank.findMany({
      orderBy: [{ rankOrder: "asc" }, { name: "asc" }],
      include: {
        patterns: {
          select: { pattern: true },
          orderBy: { pattern: "asc" },
        },
      },
    });

    return NextResponse.json({
      success: true,
      ranks: savedRanks.map((rank) => ({
        id: rank.id,
        name: rank.name,
        rankOrder: rank.rankOrder,
        allocationPct: rank.allocationPct.toFixed(2),
        status: rank.status,
        patterns: rank.patterns.map((item) => item.pattern),
      })),
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "PRIZE_RANK_NOT_FOUND"
    ) {
      return NextResponse.json(
        { error: "A prize rank no longer exists. Refresh and try again." },
        { status: 409 },
      );
    }

    console.error("SAVE_ADMIN_PRIZES_ERROR:", error);

    return NextResponse.json(
      { error: "Unable to save prize configuration." },
      { status: 500 },
    );
  }
}
