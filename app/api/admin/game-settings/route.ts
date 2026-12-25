import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/admin";

export const runtime = "nodejs";

type GameSettingsInput = {
  cardPrice: string;
  maxCardsPerPlayer: number;
  maxCardsPerRound: number;
  salesDurationSeconds: number;
  drawIntervalMs: number;
  maxDrawCount: number;
  breakDurationSeconds: number;
  prizePoolPercent: string;
};

/* -------------------------------------------------------------------------- */
/* Validation helpers                                                         */
/* -------------------------------------------------------------------------- */

function parsePositiveDecimal(
  value: unknown,
  maxValue: number,
): Prisma.Decimal | null {
  if (
    typeof value !== "string" &&
    typeof value !== "number"
  ) {
    return null;
  }

  const text = String(value).trim();

  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    return null;
  }

  const decimal = new Prisma.Decimal(text);

  if (
    !decimal.isFinite() ||
    decimal.lte(0) ||
    decimal.gt(maxValue)
  ) {
    return null;
  }

  return decimal;
}

function parseInteger(
  value: unknown,
  min: number,
  max: number,
): number | null {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  ) {
    return null;
  }

  return value;
}

function validateSettings(
  data: Record<string, unknown>,
): GameSettingsInput | null {
  const cardPrice = parsePositiveDecimal(
    data.cardPrice,
    1_000_000,
  );

  const prizePoolPercent =
    parsePositiveDecimal(
      data.prizePoolPercent,
      100,
    );

  const maxCardsPerPlayer =
    parseInteger(
      data.maxCardsPerPlayer,
      1,
      100_000,
    );

  const maxCardsPerRound =
    parseInteger(
      data.maxCardsPerRound,
      1,
      100_000,
    );
    

  const salesDurationSeconds =
    parseInteger(
      data.salesDurationSeconds,
      1,
      86_400,
    );

  const drawIntervalMs =
    parseInteger(
      data.drawIntervalMs,
      100,
      60_000,
    );

  const maxDrawCount =
    parseInteger(
      data.maxDrawCount,
      1,
      75,
    );

  const breakDurationSeconds =
    parseInteger(
      data.breakDurationSeconds,
      0,
      86_400,
    );

  if (
    !cardPrice ||
    !prizePoolPercent ||
    maxCardsPerPlayer === null ||
    maxCardsPerRound === null ||
    salesDurationSeconds === null ||
    drawIntervalMs === null ||
    maxDrawCount === null ||
    breakDurationSeconds === null
  ) {
    return null;
  }

  if (
    maxCardsPerPlayer >
    maxCardsPerRound
  ) {
    return null;
  }

  return {
    cardPrice:
      cardPrice.toString(),

    maxCardsPerPlayer,

    maxCardsPerRound,

    salesDurationSeconds,

    drawIntervalMs,

    maxDrawCount,

    breakDurationSeconds,

    prizePoolPercent:
      prizePoolPercent.toString(),
  };
}

/* -------------------------------------------------------------------------- */
/* Prisma select                                                              */
/* -------------------------------------------------------------------------- */

const settingsSelect = {
  id: true,
  version: true,
  cardPrice: true,
  maxCardsPerPlayer: true,
  maxCardsPerRound: true,
  salesDurationSeconds: true,
  drawIntervalMs: true,
  maxDrawCount: true,
  breakDurationSeconds: true,
  prizePoolPercent: true,
  isActive: true,
  createdAt: true,
  createdByAdminId: true,
} satisfies Prisma.GameConfigVersionSelect;

/* -------------------------------------------------------------------------- */
/* GET                                                                        */
/* -------------------------------------------------------------------------- */

export async function GET() {
  const auth =
    await requireAdmin(["OWNER"]);

  if (!auth.ok) {
    return auth.response;
  }

  try {
    const [
      activeConfig,
      versions,
    ] = await Promise.all([
      prisma.gameConfigVersion.findFirst({
        where: {
          isActive: true,
        },

        orderBy: {
          version: "desc",
        },

        select:
          settingsSelect,
      }),

      prisma.gameConfigVersion.findMany({
        orderBy: {
          version: "desc",
        },

        take: 20,

        select:
          settingsSelect,
      }),
    ]);

    return NextResponse.json({
      activeConfig,
      versions,
    });
  } catch (error) {
    console.error(
      "GAME_SETTINGS_GET_ERROR:",
      error,
    );

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to load game settings.",
      },
      {
        status: 500,
      },
    );
  }
}

/* -------------------------------------------------------------------------- */
/* POST                                                                       */
/* -------------------------------------------------------------------------- */

export async function POST(
  request: NextRequest,
) {
  const auth =
    await requireAdmin(["OWNER"]);

  if (!auth.ok) {
    return auth.response;
  }

  /* ------------------------------------------------------------------------ */
  /* Read JSON                                                                */
  /* ------------------------------------------------------------------------ */

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        error:
          "Invalid JSON request body.",
      },
      {
        status: 400,
      },
    );
  }

  /* ------------------------------------------------------------------------ */
  /* Validate body                                                            */
  /* ------------------------------------------------------------------------ */

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return NextResponse.json(
      {
        error:
          "Invalid request body.",
      },
      {
        status: 400,
      },
    );
  }

  const settings =
    validateSettings(
      body as Record<
        string,
        unknown
      >,
    );

  if (!settings) {
    return NextResponse.json(
      {
        error:
          "Invalid settings. Check prices, percentages, card limits, sales duration, draw speed and draw limit.",
      },
      {
        status: 400,
      },
    );
  }

  /* ------------------------------------------------------------------------ */
  /* Save configuration                                                       */
  /* ------------------------------------------------------------------------ */

  try {
    const config =
      await prisma.$transaction(
        async (tx) => {
          /*
           * Get the current active configuration.
           *
           * IMPORTANT:
           * We intentionally DO NOT touch GameRound here.
           *
           * Existing rounds keep their existing configVersionId.
           * The new active configuration is for future rounds.
           */

          const previousActive =
            await tx.gameConfigVersion.findFirst({
              where: {
                isActive: true,
              },

              orderBy: {
                version: "desc",
              },

              select: {
                id: true,
                version: true,

                cardPrice: true,

                maxCardsPerPlayer:
                  true,

                maxCardsPerRound:
                  true,

                salesDurationSeconds:
                  true,

                drawIntervalMs:
                  true,

                maxDrawCount:
                  true,

                breakDurationSeconds:
                  true,

                prizePoolPercent:
                  true,
              },
            });

          /* ---------------------------------------------------------------- */
          /* Find latest version                                              */
          /* ---------------------------------------------------------------- */

          const latestVersion =
            await tx.gameConfigVersion.findFirst({
              orderBy: {
                version: "desc",
              },

              select: {
                version: true,
              },
            });

          const nextVersion =
            (latestVersion?.version ?? 0) +
            1;

          /* ---------------------------------------------------------------- */
          /* Deactivate old configuration                                    */
          /* ---------------------------------------------------------------- */

          await tx.gameConfigVersion.updateMany({
            where: {
              isActive: true,
            },

            data: {
              isActive: false,
            },
          });

          /* ---------------------------------------------------------------- */
          /* Create new configuration                                        */
          /* ---------------------------------------------------------------- */

          const created =
            await tx.gameConfigVersion.create({
              data: {
                version:
                  nextVersion,

                cardPrice:
                  new Prisma.Decimal(
                    settings.cardPrice,
                  ),

                maxCardsPerPlayer:
                  settings.maxCardsPerPlayer,

                maxCardsPerRound:
                  settings.maxCardsPerRound,

                salesDurationSeconds:
                  settings.salesDurationSeconds,

                drawIntervalMs:
                  settings.drawIntervalMs,

                maxDrawCount:
                  settings.maxDrawCount,

                breakDurationSeconds:
                  settings.breakDurationSeconds,

                prizePoolPercent:
                  new Prisma.Decimal(
                    settings.prizePoolPercent,
                  ),

                isActive: true,

                createdByAdminId:
                  auth.admin.id,
              },

              select:
                settingsSelect,
            });

          /* ---------------------------------------------------------------- */
          /* Audit log                                                       */
          /* ---------------------------------------------------------------- */

          await tx.auditLog.create({
            data: {
              adminId:
                auth.admin.id,

              action:
                "GAME_SETTINGS_VERSION_CREATED",

              entityType:
                "GAME_CONFIG_VERSION",

              entityId:
                created.id,

              details: {
                version:
                  created.version,

                previousActiveVersion:
                  previousActive?.version ??
                  null,

                before: previousActive
                  ? {
                      cardPrice:
                        previousActive.cardPrice.toString(),

                      maxCardsPerPlayer:
                        previousActive.maxCardsPerPlayer,

                      maxCardsPerRound:
                        previousActive.maxCardsPerRound,

                      salesDurationSeconds:
                        previousActive.salesDurationSeconds,

                      drawIntervalMs:
                        previousActive.drawIntervalMs,

                      maxDrawCount:
                        previousActive.maxDrawCount,

                      breakDurationSeconds:
                        previousActive.breakDurationSeconds,

                      prizePoolPercent:
                        previousActive.prizePoolPercent.toString(),
                    }
                  : null,

                after: {
                  cardPrice:
                    created.cardPrice.toString(),

                  maxCardsPerPlayer:
                    created.maxCardsPerPlayer,

                  maxCardsPerRound:
                    created.maxCardsPerRound,

                  salesDurationSeconds:
                    created.salesDurationSeconds,

                  drawIntervalMs:
                    created.drawIntervalMs,

                  maxDrawCount:
                    created.maxDrawCount,

                  breakDurationSeconds:
                    created.breakDurationSeconds,

                  prizePoolPercent:
                    created.prizePoolPercent.toString(),
                },
              },
            },
          });

          return created;
        },

        {
          isolationLevel:
            Prisma.TransactionIsolationLevel
              .Serializable,

          maxWait: 5000,

          timeout: 15000,
        },
      );

    /* ---------------------------------------------------------------------- */
    /* Success                                                                */
    /* ---------------------------------------------------------------------- */

    return NextResponse.json({
      message:
        "Game settings saved successfully. The new configuration will be used by the next round. The current round will continue using its existing settings.",

      config,
    });
  } catch (error) {
    console.error(
      "GAME_SETTINGS_CREATE_ERROR:",
      error,
    );

    /* ---------------------------------------------------------------------- */
    /* Prisma known error                                                     */
    /* ---------------------------------------------------------------------- */

    if (
      error instanceof
      Prisma.PrismaClientKnownRequestError
    ) {
      return NextResponse.json(
        {
          error:
            `Database error ${error.code}: ${error.message}`,
        },
        {
          status: 500,
        },
      );
    }

    /* ---------------------------------------------------------------------- */
    /* Prisma validation error                                                */
    /* ---------------------------------------------------------------------- */

    if (
      error instanceof
      Prisma.PrismaClientValidationError
    ) {
      return NextResponse.json(
        {
          error:
            `Prisma validation error: ${error.message}`,
        },
        {
          status: 500,
        },
      );
    }

    /* ---------------------------------------------------------------------- */
    /* Normal error                                                           */
    /* ---------------------------------------------------------------------- */

    if (error instanceof Error) {
      return NextResponse.json(
        {
          error:
            error.message,
        },
        {
          status: 500,
        },
      );
    }

    return NextResponse.json(
      {
        error:
          "Unable to save game settings.",
      },
      {
        status: 500,
      },
    );
  }
}